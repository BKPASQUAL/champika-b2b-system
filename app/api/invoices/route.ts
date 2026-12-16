import { NextRequest, NextResponse, after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { isPlaceholderProduct, placeholderUnitCost } from "@/lib/placeholder-product";
import { z } from "zod";
import { BUSINESS_IDS, BUSINESS_NAMES } from "@/app/config/business-constants";
import { triggerAgencyBillsForInvoice } from "@/app/lib/inter-branch-billing";
import { getOrCreateActiveRepBook, getNextInvoiceNumber, getNextOrangeManualRef } from "@/lib/invoice-books";
import { checkCustomerOverdueStatus, markCustomerUnlockAsUsed, isSingleUseUnlock } from "@/lib/customer-overdue";
import { sortLayersFifo } from "@/lib/fifo-rebuild";
import {
  findExistingByClientRequestId,
  findPossibleDuplicate,
  isMissingColumnError,
  undoHalfSavedOrder,
  type ExistingRequestResult,
} from "@/lib/invoice-duplicates";

/** Answer for a save that was already received: the existing bill, same shape as a new one. */
function existingRequestResponse(existing: ExistingRequestResult) {
  if (existing.state === "done") {
    return NextResponse.json(
      {
        message: "This bill was already saved",
        alreadySaved: true,
        invoiceNo: existing.invoice.invoice_no,
        manualInvoiceNo: existing.invoice.manual_invoice_no || null,
        orderId: existing.order.order_id,
        data: existing.invoice,
      },
      { status: 200 }
    );
  }
  if (existing.state === "in_progress") {
    return NextResponse.json(
      { error: "This bill is still being saved. Wait a few seconds, then press Save again.", inProgress: true },
      { status: 409 }
    );
  }
  return NextResponse.json(
    {
      error: `An earlier save of this bill stopped half way (order ${existing.orderId}) and could not be cleaned up. Ask the office to remove it in Admin → Half-saved Orders, then save again.`,
    },
    { status: 409 }
  );
}

// --- Validation Schemas ---

const invoiceItemSchema = z.object({
  productId: z.string(),
  sku: z.string().optional().nullable(),
  productName: z.string().optional().nullable(),
  customName: z.string().optional().nullable(), // per-invoice printed name
  quantity: z.number().min(1),
  freeQuantity: z.number().default(0),
  unit: z.string().optional().nullable().or(z.literal("")),
  mrp: z.number(),
  unitPrice: z.number(),
  // ✅ Discount Fields
  discountPercent: z.number().default(0),
  discountAmount: z.number().default(0),
  total: z.number(), // Line total (Qty * Price - Item Discount)
});

const returnItemInputSchema = z.object({
  productId: z.string(),
  quantity: z.number().min(0.001),
  returnType: z.enum(["Good", "Damage", "Exchange"]),
  reason: z.string().optional().nullable(),
});

// Retail walk-in: good items the customer brings back, taken off this bill
const goodReturnSchema = z.object({
  productId: z.string(),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0),
  total: z.number().min(0),
  // Original bill the item was bought on (optional) — stored as id so that bill
  // does not list this return as its own
  fromInvoiceId: z.string().uuid().optional().nullable(),
});

const invoiceSchema = z.object({
  customerId: z.string().min(1, "Customer is required"),
  salesRepId: z.string().min(1).optional().nullable(),
  businessId: z.string().optional().nullable(),
  invoiceDate: z.string().optional().nullable(),
  dueDate: z.string().optional().nullable(),
  // ✅ NEW: Manual Invoice Number Field
  manual_invoice_no: z.string().optional().nullable(),
  items: z.array(invoiceItemSchema).min(1, "At least one item is required"),
  // ✅ NEW: Returns Field
  returnItems: z.array(returnItemInputSchema).optional(),
  subTotal: z.number(),
  // ✅ Extra Discount Fields
  extraDiscountPercent: z.number().default(0),
  extraDiscountAmount: z.number().default(0),
  grandTotal: z.number(),
  notes: z.string().optional().nullable(),
  // "MRP" = bill prints MRP | Disc% | Unit Price (saved as a [PRINT_FORMAT:MRP] tag in order notes)
  printFormat: z.enum(["STANDARD", "MRP"]).optional().nullable(),
  orderStatus: z
    .enum([
      "Pending",
      "Processing",
      "Checking",
      "Loading",
      "In Transit",
      "Delivered",
      "Completed",
      "Cancelled",
    ])
    .default("Pending"),
  // Payment Fields
  paymentType: z.string().default("Cash"),
  paymentMethod: z.string().optional().nullable(),
  cashDiscountPercent: z.number().default(0),
  cashDiscountAmount: z.number().default(0),
  paymentStatus: z
    .enum(["Paid", "Unpaid", "Partial", "Overdue"])
    .default("Unpaid"),
  paidAmount: z.number().default(0),
  // Performer info (logged-in user who created this invoice)
  performedByName: z.string().optional().nullable(),
  performedByEmail: z.string().optional().nullable(),
  userId: z.string().optional().nullable(),
  isIncorrect: z.boolean().optional().default(false),
  goodReturns: z.array(goodReturnSchema).optional(),
});

// --- GET: Fetch All Invoices ---
// Fetch rows where `column` is in `ids`, in batches (keeps URLs short and each query fast)
async function fetchByIds(table: string, select: string, column: string, ids: string[]): Promise<any[]> {
  const BATCH = 200;
  const CONCURRENCY = 6;
  const batches: string[][] = [];
  for (let i = 0; i < ids.length; i += BATCH) batches.push(ids.slice(i, i + BATCH));

  const rows: any[] = [];
  for (let i = 0; i < batches.length; i += CONCURRENCY) {
    const results = await Promise.all(
      batches.slice(i, i + CONCURRENCY).map(async (batch) => {
        // Page inside the batch too — PostgREST caps each response at 1000 rows
        const out: any[] = [];
        for (let from = 0; ; from += 1000) {
          const { data, error } = await supabaseAdmin
            .from(table)
            .select(select)
            .in(column, batch)
            .order("id")
            .range(from, from + 999);
          if (error) throw error;
          out.push(...(data || []));
          if (!data || data.length < 1000) break;
        }
        return out;
      })
    );
    for (const r of results) rows.push(...r);
  }
  return rows;
}

function groupBy(rows: any[], key: string): Map<string, any[]> {
  const map = new Map<string, any[]>();
  for (const row of rows) {
    const k = row[key];
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(row);
  }
  return map;
}

/**
 * GET /api/invoices — invoice list.
 *
 * Filters (all optional):
 *   businessId | customerId   whose invoices
 *   repId                     only this sales rep's invoices
 *   status=Unpaid,Partial     invoice status(es). "Overdue" is not a stored
 *                             status: it returns invoices with an amount due
 *                             (the page applies its own age rule on top).
 *   pastDue=1                 not Paid and due date passed (= summary pastDueCount)
 *   search=INV-123           invoice no., manual invoice no. or shop name contains
 *   profit=1                  include `profit` (needs every order line — heavy;
 *                             only profit screens ask for it, others get 0)
 * Paging (optional): page=1&pageSize=50 returns
 *   { rows, total, page, pageSize } instead of the plain array.
 * summary=1: only totals { count, totalAmount, paidAmount, dueAmount,
 *   pastDueCount } over the business/rep/customer filter (no rows).
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const businessId = searchParams.get("businessId");
    const repId = searchParams.get("repId");
    const customerIdParam = searchParams.get("customerId");
    const withProfit = searchParams.get("profit") === "1";
    const pastDue = searchParams.get("pastDue") === "1";
    // Today in Sri Lanka (UTC+5:30). Due today is not yet overdue.
    const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
    const statuses = (searchParams.get("status") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    // Characters that would break a PostgREST or() filter are dropped.
    const search = (searchParams.get("search") || "").replace(/[,()*%\\]/g, " ").trim();
    const pageParam = Number(searchParams.get("page"));
    const paged = Number.isInteger(pageParam) && pageParam >= 1;
    const requestedSize = Number(searchParams.get("pageSize")) || 50;
    const clientPageSize = Math.min(Math.max(Math.floor(requestedSize), 1), 500);

    const LIST_SELECT = `
          *,
          customers!inner (
            shop_name,
            owner_name,
            business_id
          ),
          orders!inner (
            status,
            order_date,
            business_id,
            sales_rep_id,
            profiles!orders_sales_rep_id_fkey (
              full_name
            )
          )
        `;
    // Just the amounts, for the totals cards (summary=1).
    const SUMMARY_SELECT = `
          total_amount, paid_amount, due_amount, status, due_date,
          customers!inner ( business_id ),
          orders!inner ( sales_rep_id )
        `;

    // Search also matches the customer's shop name: find those customers first.
    let searchCustomerIds: string[] = [];
    if (search) {
      let custQuery = supabaseAdmin.from("customers").select("id").ilike("shop_name", `%${search}%`).limit(100);
      if (businessId && !customerIdParam) custQuery = custQuery.eq("business_id", businessId);
      const { data: custRows, error: custErr } = await custQuery;
      if (custErr) throw custErr;
      searchCustomerIds = (custRows || []).map((c: any) => c.id);
    }

    // listFilters: status + search. Summary totals ignore them (they cover
    // all of the business/rep/customer's invoices, like the page always showed).
    const buildQuery = (select: string, from: number, to: number, withCount: boolean, listFilters: boolean) => {
      let query = supabaseAdmin
        .from("invoices")
        .select(select, withCount ? { count: "exact" } : undefined)
        .order("created_at", { ascending: false })
        .order("id", { ascending: true }) // stable order so pages never repeat/skip rows
        .range(from, to);

      // Filter invoices to only those belonging to this customer or business
      if (customerIdParam) {
        query = query.eq("customer_id", customerIdParam);
      } else if (businessId) {
        query = query.eq("customers.business_id", businessId);
      }

      // Filter by the sales rep if repId is provided
      if (repId) {
        query = query.eq("orders.sales_rep_id", repId);
      }

      if (listFilters) {
        if (pastDue) query = query.neq("status", "Paid").lt("due_date", today);
        if (statuses.includes("Overdue")) {
          query = query.gt("due_amount", 0);
        } else if (statuses.length > 0) {
          query = query.in("status", statuses);
        }

        if (search) {
          const ors = [`invoice_no.ilike.%${search}%`, `manual_invoice_no.ilike.%${search}%`];
          if (searchCustomerIds.length) ors.push(`customer_id.in.(${searchCustomerIds.join(",")})`);
          query = query.or(ors.join(","));
        }
      }
      return query;
    };

    if (searchParams.get("summary") === "1") {
      const summary = { count: 0, totalAmount: 0, paidAmount: 0, dueAmount: 0, pastDueCount: 0 };
      for (let page = 0; ; page++) {
        const { data, error } = await buildQuery(SUMMARY_SELECT, page * 1000, page * 1000 + 999, false, false);
        if (error) throw error;
        for (const inv of (data || []) as any[]) {
          summary.count++;
          summary.totalAmount += Number(inv.total_amount) || 0;
          summary.paidAmount += Number(inv.paid_amount) || 0;
          summary.dueAmount += Number(inv.due_amount) || 0;
          if (inv.status !== "Paid" && inv.due_date && String(inv.due_date).slice(0, 10) < today) summary.pastDueCount++;
        }
        if (!data || data.length < 1000) break;
      }
      return NextResponse.json(summary);
    }

    let rawInvoices: any[] = [];
    let total = 0;

    if (paged) {
      const from = (pageParam - 1) * clientPageSize;
      const { data, error, count } = await buildQuery(LIST_SELECT, from, from + clientPageSize - 1, true, true);
      if (error) throw error;
      rawInvoices = data || [];
      total = count ?? rawInvoices.length;
    } else {
      // Chunked fetching to bypass Supabase PostgREST default 1000-row cap
      const pageSize = 1000;
      for (let page = 0; ; page++) {
        const { data, error } = await buildQuery(LIST_SELECT, page * pageSize, (page + 1) * pageSize - 1, false, true);
        if (error) throw error;
        if (!data || data.length === 0) break;
        rawInvoices.push(...data);
        if (data.length < pageSize) break;
      }
    }

    // Order items and payments are loaded separately, in batches by id.
    // Joining them into the query above made each page take 6s+ and hit the
    // database statement timeout; a direct lookup by id takes ~0.2s per batch.
    // Order items are only needed for profit — skipped unless asked for.
    const orderIds = [...new Set(rawInvoices.map((inv: any) => inv.order_id).filter(Boolean))];
    const invoiceIds = rawInvoices.map((inv: any) => inv.id);
    const [allItems, allPayments] = await Promise.all([
      withProfit
        ? fetchByIds(
            "order_items",
            "order_id, quantity, free_quantity, actual_unit_cost, total_price",
            "order_id",
            orderIds
          )
        : Promise.resolve([] as any[]),
      fetchByIds(
        "payments",
        "id, invoice_id, amount, payment_date, receipt_number, is_cancelled, method, cheque_no, cheque_date, cheque_status",
        "invoice_id",
        invoiceIds
      ),
    ]);
    const itemsByOrder = groupBy(allItems, "order_id");
    const paymentsByInvoice = groupBy(allPayments, "invoice_id");
    for (const inv of rawInvoices) {
      if (inv.orders) inv.orders.order_items = itemsByOrder.get(inv.order_id) || [];
      inv.payments = paymentsByInvoice.get(inv.id) || [];
    }

    // Map to frontend format
    const invoices = rawInvoices.map((inv: any) => {
      const repName = inv.orders?.profiles?.full_name || "Champika Hardware - Direct";
      const orderStatus = inv.orders?.status || "Pending";
      const bId = inv.orders?.business_id ?? inv.customers?.business_id ?? null;

      // --- 💰 PROFIT CALCULATION ---
      let totalProfit = 0;
      const items = inv.orders?.order_items || [];

      items.forEach((item: any) => {
        const revenue = item.total_price || 0;
        const unitCost = item.actual_unit_cost != null ? Number(item.actual_unit_cost) : 0;
        const cost = (item.quantity || 0) * unitCost;
        totalProfit += revenue - cost;
      });

      const activePayments = (inv.payments || []).filter((p: any) => !p.is_cancelled && p.receipt_number);
      const receiptNumbers = Array.from(new Set(activePayments.map((p: any) => p.receipt_number))).join(", ");

      const returnedPayments = (inv.payments || []).filter(
        (p: any) =>
          !p.is_cancelled &&
          (p.cheque_status?.toLowerCase() === "returned" || p.cheque_status?.toLowerCase() === "bounced")
      );
      const hasReturnedCheque = returnedPayments.length > 0;
      const returnedChequeCount = returnedPayments.length;
      const returnedChequeNos = Array.from(
        new Set(
          returnedPayments
            .map((p: any) => {
              const raw = (p.cheque_no || "").trim();
              // Remove branch code e.g. "117182 (Branch: 541)" -> "117182"
              return raw.replace(/\s*\([^)]*\)/g, "").trim();
            })
            .filter(Boolean)
        )
      ).join(", ");
      const returnedChequeAmount = returnedPayments.reduce(
        (sum: number, p: any) => sum + Number(p.amount || 0),
        0
      );
      const returnedCheques = returnedPayments.map((p: any) => ({
        id: p.id,
        chequeNo: (p.cheque_no || "").replace(/\s*\([^)]*\)/g, "").trim(),
        amount: Number(p.amount || 0),
        date: p.cheque_date || p.payment_date,
        status: p.cheque_status,
      }));

      return {
        id: inv.id,
        invoiceNo: inv.invoice_no,
        manualInvoiceNo: inv.manual_invoice_no, // ✅ Explicitly Mapped
        receiptNumber: receiptNumbers || null, // ✅ NEW: Receipt Number(s) for invoice
        orderId: inv.order_id,
        date: inv.orders?.order_date
          ? new Date(inv.orders.order_date).toISOString().split("T")[0]
          : inv.created_at
            ? new Date(inv.created_at).toISOString().split("T")[0]
            : new Date().toISOString().split("T")[0],
        customerId: inv.customer_id,
        customerName: inv.customers?.shop_name || "Unknown Customer",
        salesRepName: repName,
        totalAmount: inv.total_amount,
        paidAmount: inv.paid_amount,
        dueAmount: inv.due_amount,
        status: inv.status,
        orderStatus: orderStatus,
        dueDate: inv.due_date,
        createdAt: inv.created_at,
        businessId: bId,
        profit: totalProfit,
        isIncorrect: inv.is_incorrect || false,
        hasReturnedCheque,
        returnedChequeCount,
        returnedChequeNos: returnedChequeNos || null,
        returnedChequeAmount,
        returnedCheques,
      };
    });

    if (paged) {
      return NextResponse.json({ rows: invoices, total, page: pageParam, pageSize: clientPageSize });
    }
    return NextResponse.json(invoices);
  } catch (error: any) {
    console.error("API Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// --- POST: Create New Order / Invoice ---
export async function POST(request: NextRequest) {
  // Set once the order row is made, cleared once its invoice is made. If the save fails in
  // between, the catch below undoes the order so no half bill is left behind.
  let halfSavedOrderId: string | null = null;
  try {
    const body = await request.json();
    const val = invoiceSchema.parse(body);

    // -------------------------------------------------------------
    // 0. Duplicate bill protection (see lib/invoice-duplicates.ts)
    // -------------------------------------------------------------
    // a) Same save received again (weak connection / double tap / retry): return that bill.
    const clientRequestId: string | null =
      typeof body.clientRequestId === "string" && body.clientRequestId.length > 0 && body.clientRequestId.length <= 100
        ? body.clientRequestId
        : null;
    if (clientRequestId) {
      const existing = await findExistingByClientRequestId(clientRequestId);
      if (existing?.state === "failed") {
        // The earlier save of this same bill died half way (no invoice): clean it up, then save fresh
        const undo = await undoHalfSavedOrder(existing.orderDbId).catch((e) => {
          console.error("Could not undo half-saved order", existing.orderId, e);
          return { undone: false };
        });
        if (!undo.undone) return existingRequestResponse(existing);
      } else if (existing) {
        return existingRequestResponse(existing);
      }
    }

    // b) Same customer, same items and amount a few minutes ago: ask the user first.
    if (body.checkDuplicate === true && body.allowDuplicate !== true) {
      const dup = await findPossibleDuplicate({
        customerId: val.customerId,
        grandTotal: val.grandTotal,
        items: val.items,
      });
      if (dup) {
        return NextResponse.json(
          {
            error: `A bill with the same items and amount was already made for this customer (${dup.invoiceNo}).`,
            possibleDuplicate: dup,
          },
          { status: 409 }
        );
      }
    }

    // Duplicate manual invoice number check
    if (val.manual_invoice_no) {
      const { data: dup } = await supabaseAdmin
        .from("invoices")
        .select("invoice_no")
        .eq("manual_invoice_no", val.manual_invoice_no)
        .maybeSingle();
      if (dup) {
        return NextResponse.json(
          { error: `Manual invoice number "${val.manual_invoice_no}" is already used by invoice ${dup.invoice_no}. Please use a unique reference number.` },
          { status: 409 }
        );
      }
    }

    // -------------------------------------------------------------
    // 1. Resolve business_id first — needed to determine invoice prefix & overdue enforcement.
    //    If not sent (e.g. rep portal), look it up from the customer.
    // -------------------------------------------------------------
    let resolvedBusinessId: string | null = val.businessId || null;
    if (!resolvedBusinessId) {
      const { data: custBizData } = await supabaseAdmin
        .from("customers")
        .select("business_id")
        .eq("id", val.customerId)
        .maybeSingle();
      resolvedBusinessId = custBizData?.business_id || null;
    }

    const isDistribution = resolvedBusinessId === BUSINESS_IDS.CHAMPIKA_DISTRIBUTION;
    const isOrangeAgency = resolvedBusinessId === BUSINESS_IDS.ORANGE_AGENCY;
    const isRepPortal =
      body.performedByRole === "rep" ||
      body.source === "rep" ||
      (!val.businessId && Boolean(val.salesRepId));

    // -------------------------------------------------------------
    // Customer Overdue Invoicing Block Check (60d Orange/Sierra, 90d Others)
    // Enforced for Champika Hardware Distribution, Orange Agency and Sales Rep portals.
    // Retail (always allowed), Sierra, Wireman, and Walk-in customers are EXEMPT.
    // -------------------------------------------------------------
    let overdueStatus: any = null;
    if (isDistribution || isOrangeAgency || isRepPortal) {
      const requesterUserId = val.salesRepId || body.userId || body.salesRepId || null;
      overdueStatus = await checkCustomerOverdueStatus(val.customerId, {
        userId: requesterUserId,
        userRole: body.performedByRole || undefined,
        businessId: resolvedBusinessId,
        isRep: isRepPortal,
      });
      if (overdueStatus?.isBlocked) {
        return NextResponse.json(
          {
            error:
              overdueStatus.blockReason ||
              "Customer invoicing is blocked due to 60+ days overdue bills. Admin authorization is required.",
            isCustomerBlocked: true,
            overdueDetails: overdueStatus,
          },
          { status: 403 }
        );
      }
    }

    // -------------------------------------------------------------
    // 2. Generate Invoice Number with per-business prefix or Sales Rep assigned Invoice Book
    // -------------------------------------------------------------
    const initialInv = await getNextInvoiceNumber(resolvedBusinessId, val.salesRepId, 0);

    // Orange Agency: the Manual Ref is generated automatically (CINV005400003833 …)
    const manualRef: string | null =
      val.manual_invoice_no ||
      (resolvedBusinessId === BUSINESS_IDS.ORANGE_AGENCY ? await getNextOrangeManualRef() : null);
    let invoiceNo = initialInv.invoiceNo;
    let usedRepBookId = initialInv.isFromRepBook ? initialInv.bookId : null;
    // -------------------------------------------------------------

    // 3. Calculate Dates
    const invoiceDate =
      val.invoiceDate || new Date().toISOString().split("T")[0];
    const dueDate =
      val.dueDate ||
      (() => {
        const date = new Date(invoiceDate);
        date.setDate(date.getDate() + 30);
        return date.toISOString().split("T")[0];
      })();

    // 4. Create Order Record
    const orderId = `ORD-${Date.now()}`;

    let combinedNotes = val.notes || "";
    if (val.paymentMethod) {
      combinedNotes = `[PAYMENT_METHOD:${val.paymentMethod}]` + combinedNotes;
    }
    if (val.cashDiscountPercent > 0 || val.cashDiscountAmount > 0) {
      combinedNotes = `[CASH_DISCOUNT_PERCENT:${val.cashDiscountPercent}][CASH_DISCOUNT_AMOUNT:${val.cashDiscountAmount}]` + combinedNotes;
    }
    if (val.printFormat === "MRP") {
      combinedNotes = `[PRINT_FORMAT:MRP]` + combinedNotes;
    }

    const orderRow = {
      order_id: orderId,
      customer_id: val.customerId,
      sales_rep_id: val.salesRepId,
      order_date: invoiceDate,
      status: val.orderStatus,
      total_amount: val.grandTotal,
      notes: combinedNotes || null,
      created_by: val.userId || val.salesRepId,
      business_id: resolvedBusinessId,
      extra_discount_percent: val.extraDiscountPercent,
      extra_discount_amount: val.extraDiscountAmount,
    };
    let { data: orderData, error: orderError } = await supabaseAdmin
      .from("orders")
      .insert(clientRequestId ? { ...orderRow, client_request_id: clientRequestId } : orderRow)
      .select()
      .single();

    // The same save arrived twice at the same moment: the other one won, return its bill
    if (orderError?.code === "23505" && clientRequestId && /client_request_id/.test(orderError.message || "")) {
      const existing = await findExistingByClientRequestId(clientRequestId);
      if (existing) return existingRequestResponse(existing);
    }
    // Column not added yet (add-order-client-request-id.sql not run): save without it
    if (orderError && clientRequestId && isMissingColumnError(orderError)) {
      console.warn("orders.client_request_id missing — run add-order-client-request-id.sql");
      ({ data: orderData, error: orderError } = await supabaseAdmin
        .from("orders")
        .insert(orderRow)
        .select()
        .single());
    }

    if (orderError) throw orderError;
    halfSavedOrderId = orderData.id;

    // --- 4. Prepare Order Items & Calculate Commissions ---

    const productIds = [...new Set(val.items.map((i) => i.productId))];

    const [productsRes, costLayersRes, productSuppliersRes] = await Promise.all([
      supabaseAdmin
        .from("products")
        .select("id, commission_type, commission_value, cost_price, actual_cost_price, supplier_name, category, sub_category")
        .in("id", productIds),
      // Fetch FIFO cost layers oldest-first for all products in this invoice
      supabaseAdmin
        .from("product_cost_layers")
        .select(`
          id,
          product_id,
          cost_price,
          remaining_quantity,
          purchase_id,
          created_at,
          purchases (
            purchase_date,
            supplier_id,
            suppliers (
              id,
              name
            )
          )
        `)
        .in("product_id", productIds)
        .gt("remaining_quantity", 0)
        .order("created_at", { ascending: true }),
      supabaseAdmin
        .from("product_suppliers")
        .select("product_id, supplier_id, supplier_name, commission_value")
        .in("product_id", productIds)
    ]);

    const products = productsRes.data;

    // Fetch commission rules for all potential suppliers to avoid query-in-loop
    const suppliersSet = new Set<string>();
    (products || []).forEach((p) => { if (p.supplier_name) suppliersSet.add(p.supplier_name); });
    (productSuppliersRes.data || []).forEach((ps) => { if (ps.supplier_name) suppliersSet.add(ps.supplier_name); });
    (costLayersRes.data || []).forEach((layer: any) => {
      const name = layer.purchases?.suppliers?.name;
      if (name) suppliersSet.add(name);
    });

    const uniqueSupplierNames = Array.from(suppliersSet);
    let commissionRules: any[] = [];
    if (uniqueSupplierNames.length > 0) {
      const { data: rules } = await supabaseAdmin
        .from("commission_rules")
        .select("supplier_name, category, sub_category, rate")
        .in("supplier_name", uniqueSupplierNames);
      commissionRules = rules || [];
    }

    // Build mutable in-memory FIFO layer queue per product
    const layerMap: Record<string, any[]> = {};
    // Same order as the FIFO rebuild (bill date), so invoice costs match it
    sortLayersFifo((costLayersRes.data || []) as any[]).forEach((layer: any) => {
      if (!layerMap[layer.product_id]) layerMap[layer.product_id] = [];
      layerMap[layer.product_id].push({
        id: layer.id,
        cost_price: Number(layer.cost_price),
        remaining_quantity: Number(layer.remaining_quantity),
        purchase_id: layer.purchase_id,
        purchases: layer.purchases,
      });
    });

    // Track final remaining quantities for each consumed layer
    const layerFinalQty: Map<string, number> = new Map();

    let totalCommissionForOrder = 0;
    const grossSubtotal = val.items.reduce((sum, item) => sum + item.total, 0);
    const globalDiscountAmount = val.extraDiscountAmount || 0;

    const orderItems = val.items.map((item) => {
      const product = products?.find((p) => p.id === item.productId);

      // Actual Selling Price Calculation
      const totalQty = item.quantity + item.freeQuantity;
      const discountShare =
        grossSubtotal > 0
          ? (item.total / grossSubtotal) * globalDiscountAmount
          : 0;
      const netLineTotal = item.total - discountShare;
      const actualUnitPrice = totalQty > 0 ? netLineTotal / totalQty : 0;

      // FIFO Cost & Commission Calculation: consume oldest cost layers first
      const layers = layerMap[item.productId] || [];
      let fifoCost = 0;
      let commissionEarned = 0;

      if (layers.length > 0) {
        let needed = totalQty;
        let totalCostForItem = 0;

        for (const layer of layers) {
          if (needed <= 0) break;
          const consume = Math.min(needed, layer.remaining_quantity);
          totalCostForItem += consume * layer.cost_price;

          // Resolve supplier for this layer
          const layerSupplierName = layer.purchases?.suppliers?.name || product?.supplier_name;
          const layerSupplierId = layer.purchases?.supplier_id;

          // Determine commission rate for this specific chunk
          let rate = product?.commission_value || 0; // default fallback
          let resolved = false;

          // 1. Check custom override in product_suppliers
          if (layerSupplierId) {
            const override = productSuppliersRes.data?.find(
              (ps: any) => ps.product_id === item.productId && ps.supplier_id === layerSupplierId
            );
            if (override && override.commission_value !== null && override.commission_value !== undefined) {
              rate = Number(override.commission_value);
              resolved = true;
            }
          }

          // 2. Look up from commission rules
          if (!resolved && layerSupplierName) {
            const rules = commissionRules.filter((r: any) => r.supplier_name === layerSupplierName);
            if (rules.length > 0) {
              const subCatRule = product?.sub_category ? rules.find((r: any) => r.category === product.category && r.sub_category === product.sub_category) : null;
              const catRule = rules.find((r: any) => r.category === product?.category && !r.sub_category);
              const globalRule = rules.find((r: any) => r.category === "ALL");
              
              if (subCatRule) {
                rate = subCatRule.rate;
              } else if (catRule) {
                rate = catRule.rate;
              } else if (globalRule) {
                rate = globalRule.rate;
              }
            }
          }

          // Compute commission for this chunk
          if (product?.commission_type === "percentage" || !product?.commission_type) {
            const chunkRevenue = item.unitPrice * consume;
            commissionEarned += (chunkRevenue * rate) / 100;
          } else if (product?.commission_type === "fixed") {
            commissionEarned += rate * consume;
          }

          layer.remaining_quantity -= consume;
          // Record the updated remaining qty for this layer
          layerFinalQty.set(layer.id, layer.remaining_quantity);
          needed -= consume;
        }

        // If more qty sold than layers cover, use the fallback supplier
        if (needed > 0) {
          const fallbackSupplierName = product?.supplier_name;
          let rate = product?.commission_value || 0;

          if (fallbackSupplierName) {
            const rules = commissionRules.filter((r: any) => r.supplier_name === fallbackSupplierName);
            if (rules.length > 0) {
              const subCatRule = product?.sub_category ? rules.find((r: any) => r.category === product.category && r.sub_category === product.sub_category) : null;
              const catRule = rules.find((r: any) => r.category === product?.category && !r.sub_category);
              const globalRule = rules.find((r: any) => r.category === "ALL");
              
              if (subCatRule) {
                rate = subCatRule.rate;
              } else if (catRule) {
                rate = catRule.rate;
              } else if (globalRule) {
                rate = globalRule.rate;
              }
            }
          }

          if (product?.commission_type === "percentage" || !product?.commission_type) {
            const chunkRevenue = item.unitPrice * needed;
            commissionEarned += (chunkRevenue * rate) / 100;
          } else if (product?.commission_type === "fixed") {
            commissionEarned += rate * needed;
          }

          if (layers.length > 0) {
            totalCostForItem += needed * layers[layers.length - 1].cost_price;
          } else {
            totalCostForItem += needed * Number(product?.actual_cost_price || product?.cost_price || 0);
          }
        }

        fifoCost = totalQty > 0 ? totalCostForItem / totalQty : 0;
      } else {
        // No cost layers yet — fall back to current product cost and commission
        fifoCost = Number(product?.actual_cost_price || product?.cost_price || 0);
        let rate = product?.commission_value || 0;
        if (product?.commission_type === "percentage" || !product?.commission_type) {
          const itemTotal = item.unitPrice * item.quantity;
          commissionEarned = (itemTotal * rate) / 100;
        } else if (product?.commission_type === "fixed") {
          commissionEarned = rate * item.quantity;
        }
      }

      totalCommissionForOrder += commissionEarned;

      return {
        order_id: orderData.id,
        product_id: item.productId,
        // Only send when set, so normal invoices don't depend on the column
        ...(item.customName?.trim() ? { custom_name: item.customName.trim() } : {}),
        quantity: item.quantity,
        free_quantity: item.freeQuantity,
        unit_price: item.unitPrice,
        actual_unit_price: actualUnitPrice,
        actual_unit_cost: isPlaceholderProduct(item.productId) ? placeholderUnitCost(item) : fifoCost,
        total_price: item.total,
        commission_earned: commissionEarned,
        discount_percent: item.discountPercent,
        discount_amount: item.discountAmount,
      };
    });

    const { error: itemsError } = await supabaseAdmin
      .from("order_items")
      .insert(orderItems);

    if (itemsError) throw itemsError;

    // Update FIFO cost layer remaining quantities
    if (layerFinalQty.size > 0) {
      await Promise.all(
        Array.from(layerFinalQty.entries()).map(([layerId, newQty]) =>
          supabaseAdmin
            .from("product_cost_layers")
            .update({ remaining_quantity: Math.max(0, newQty) })
            .eq("id", layerId),
        ),
      );
    }

    // --- 5. Record Total Rep Commission ---
    if (totalCommissionForOrder > 0) {
      await supabaseAdmin.from("rep_commissions").insert({
        rep_id: val.salesRepId,
        order_id: orderData.id,
        total_commission_amount: totalCommissionForOrder,
        status: "Pending",
        payout_date: null,
      });
    }

    // 6. Create Invoice Record (retry up to 5 times on duplicate invoice_no)
    let invoiceData: any = null;
    let invoiceError: any = null;

    const isFullyPaid = (val.grandTotal - val.paidAmount) < 100;
    const finalPaidAmount = isFullyPaid ? val.grandTotal : val.paidAmount;
    const finalPaymentStatus = isFullyPaid ? "Paid" : val.paymentStatus;

    for (let attempt = 0; attempt < 5; attempt++) {
      if (attempt > 0) {
        const nextInv = await getNextInvoiceNumber(resolvedBusinessId, val.salesRepId, attempt);
        invoiceNo = nextInv.invoiceNo;
        usedRepBookId = nextInv.isFromRepBook ? nextInv.bookId : null;
      }
      const result = await supabaseAdmin
        .from("invoices")
        .insert({
          invoice_no: invoiceNo,
          manual_invoice_no: manualRef,
          order_id: orderData.id,
          customer_id: val.customerId,
          total_amount: val.grandTotal,
          paid_amount: finalPaidAmount,
          status: finalPaymentStatus,
          due_date: dueDate,
          created_at: new Date(),
          is_incorrect: val.isIncorrect,
        })
        .select()
        .single();
      invoiceData = result.data;
      invoiceError = result.error;
      if (!invoiceError || invoiceError.code !== "23505") break;
    }

    if (invoiceError) throw invoiceError;
    halfSavedOrderId = null; // the bill exists now: never undo it

    // Consume One-Time Customer Unlock if invoice was created under authorization
    if (overdueStatus?.activeUnlock?.id && isSingleUseUnlock(overdueStatus.activeUnlock.unlockType)) {
      try {
        await markCustomerUnlockAsUsed(overdueStatus.activeUnlock.id, invoiceData.id, overdueStatus.activeUnlock.unlockType);
      } catch (unlockErr) {
        console.error("Warning marking customer unlock as used:", unlockErr);
      }
    }

    // These steps touch different tables, so run them at the same time.
    const activeUserId = val.userId || val.salesRepId || null;

    // If invoice was created from an active Rep Invoice Book in Distribution, update the current_number
    const updateInvoiceBook = async () => {
      if (!(isDistribution && usedRepBookId)) return;
      const { data: bData } = await supabaseAdmin
        .from("invoice_books")
        .select("current_number, end_number")
        .eq("id", usedRepBookId)
        .single();
      if (bData) {
        const nextCurrent = Number(bData.current_number) + 1;
        const isCompleted = nextCurrent > Number(bData.end_number);
        try {
          await supabaseAdmin
            .from("invoice_books")
            .update({
              current_number: nextCurrent,
              status: isCompleted ? "Completed" : "Active",
              updated_at: new Date().toISOString(),
            })
            .eq("id", usedRepBookId);
        } catch (e: any) {
          console.error("Error updating invoice_book counter:", e.message);
        }
      }
    };

    // Log initial creation to invoice_history
    const logHistory = async () => {
      await supabaseAdmin.from("invoice_history").insert({
        invoice_id: invoiceData.id,
        previous_data: {
          status: null,
          new_status: val.orderStatus,
        },
        changed_by: activeUserId,
        change_reason: `Order Placed & Awaiting Approval`,
        changed_at: new Date().toISOString(),
      });
    };

    // 7. Record Payment
    const recordPayment = async () => {
      if (!(val.paidAmount > 0)) return;
      await supabaseAdmin.from("payments").insert({
        invoice_id: invoiceData.id,
        customer_id: val.customerId,
        amount: val.paidAmount,
        payment_date: invoiceDate,
        method: val.paymentType,
        collected_by: val.salesRepId,
        cheque_status: val.paymentType === "Cheque" ? "Pending" : "Cleared",
      });

      // Auto-Deposit to Retail Cash if applicable
      if (
        val.paymentType === "Cash" &&
        resolvedBusinessId === BUSINESS_IDS.CHAMPIKA_RETAIL
      ) {
        const { data: retailCashAccount } = await supabaseAdmin
          .from("bank_accounts")
          .select("id, current_balance")
          .eq("account_name", "Retail Cash")
          .single();

        if (retailCashAccount) {
          const newBalance =
            (retailCashAccount.current_balance || 0) + val.paidAmount;

          await Promise.all([
            supabaseAdmin.from("account_transactions").insert({
              transaction_no: `TXN-${Date.now()}`,
              transaction_type: "Sales",
              from_account_id: null,
              to_account_id: retailCashAccount.id,
              amount: val.paidAmount,
              description: `Walk-in Sale - ${invoiceNo}`,
              transaction_date: invoiceDate,
            }),
            supabaseAdmin
              .from("bank_accounts")
              .update({ current_balance: newBalance })
              .eq("id", retailCashAccount.id),
          ]);
        }
      }
    };

    // 8. Update Customer Balance
    const updateCustomerBalance = async () => {
      const { data: cust } = await supabaseAdmin
        .from("customers")
        .select("outstanding_balance, shop_name")
        .eq("id", val.customerId)
        .single();

      if (cust) {
        const isFullyPaid = (val.grandTotal - val.paidAmount) < 100;
        const pendingAmount = isFullyPaid ? 0 : (val.grandTotal - val.paidAmount);
        if (pendingAmount !== 0) {
          await supabaseAdmin
            .from("customers")
            .update({
              outstanding_balance:
                (cust.outstanding_balance || 0) + pendingAmount,
            })
            .eq("id", val.customerId);
        }
      }
      return cust;
    };

    const [, , , customer] = await Promise.all([
      updateInvoiceBook(),
      logHistory(),
      recordPayment(),
      updateCustomerBalance(),
    ]);

    // 9. Deduct Stock
    //
    // RETAIL portal: deduct from Retail warehouse locations first,
    //   then fall back to Main Warehouse for any remainder.
    // All other portals: deduct from the rep's assigned locations,
    //   falling back to Main Warehouse if none assigned.

    const isRetailInvoice = resolvedBusinessId === BUSINESS_IDS.CHAMPIKA_RETAIL;

    let assignedLocationIds: string[] = [];
    let mainWarehouseId: string | null = null;
    let retailLocationIds: string[] = [];

    if (isRetailInvoice) {
      // Fetch all locations owned by the Retail business (primary pool)
      // Main Warehouse is the overflow fallback
      const [{ data: retailLocs }, { data: mainLoc }] = await Promise.all([
        supabaseAdmin
          .from("locations")
          .select("id")
          .eq("business_id", BUSINESS_IDS.CHAMPIKA_RETAIL),
        supabaseAdmin
          .from("locations")
          .select("id")
          .is("business_id", null)
          .eq("name", "Main Warehouse")
          .maybeSingle(),
      ]);
      retailLocationIds = (retailLocs ?? []).map((l: any) => l.id);
      mainWarehouseId = mainLoc?.id || null;
    } else {
      // Non-retail: use rep's assigned locations.
      // Website (online shop) orders always ship from the Main Warehouse.
      const isOnlineShop =
        resolvedBusinessId === BUSINESS_IDS.WEBSITE || resolvedBusinessId === BUSINESS_IDS.CHAMPIKA_WEBSITE;
      if (!isOnlineShop && val.salesRepId) {
        const { data: assignments } = await supabaseAdmin
          .from("location_assignments")
          .select("location_id")
          .eq("user_id", val.salesRepId);
        assignedLocationIds = (assignments ?? []).map((a: any) => a.location_id);
      }

      if (assignedLocationIds.length === 0) {
        const { data: mainLoc } = await supabaseAdmin
          .from("locations")
          .select("id")
          .is("business_id", null)
          .eq("name", "Main Warehouse")
          .maybeSingle();
        mainWarehouseId = mainLoc?.id || null;
        if (!mainWarehouseId) {
          const { data: anyLoc } = await supabaseAdmin
            .from("locations")
            .select("id")
            .limit(1)
            .maybeSingle();
          mainWarehouseId = anyLoc?.id || null;
        }
      }
    }

    // Sum quantities per product so each product is handled once, then run
    // different products in parallel (each product's own steps stay in order).
    const qtyByProduct = new Map<string, number>();
    for (const it of val.items) {
      qtyByProduct.set(it.productId, (qtyByProduct.get(it.productId) || 0) + it.quantity + it.freeQuantity);
    }

    await Promise.all(Array.from(qtyByProduct.entries()).map(async ([productId, totalQty]) => {
      const item = { productId };

      // Global product stock (always deducted)
      const { data: product } = await supabaseAdmin
        .from("products")
        .select("stock_quantity")
        .eq("id", item.productId)
        .single();

      if (product) {
        await supabaseAdmin
          .from("products")
          .update({ stock_quantity: (product.stock_quantity || 0) - totalQty })
          .eq("id", item.productId);
      }

      let remainingToDeduct = totalQty;

      if (isRetailInvoice) {
        // --- RETAIL: deduct Retail warehouse locations first ---
        if (retailLocationIds.length > 0) {
          const { data: retailStocks } = await supabaseAdmin
            .from("product_stocks")
            .select("id, quantity")
            .eq("product_id", item.productId)
            .in("location_id", retailLocationIds)
            .gt("quantity", 0)
            .order("quantity", { ascending: false });

          for (const stockRec of retailStocks ?? []) {
            if (remainingToDeduct <= 0) break;
            const deduct = Math.min(stockRec.quantity, remainingToDeduct);
            await supabaseAdmin
              .from("product_stocks")
              .update({ quantity: stockRec.quantity - deduct, last_updated: new Date().toISOString() })
              .eq("id", stockRec.id);
            remainingToDeduct -= deduct;
          }
        }

        // --- RETAIL: overflow → Main Warehouse ---
        if (remainingToDeduct > 0 && mainWarehouseId) {
          const { data: mainStock } = await supabaseAdmin
            .from("product_stocks")
            .select("id, quantity")
            .eq("product_id", item.productId)
            .eq("location_id", mainWarehouseId)
            .maybeSingle();

          if (mainStock) {
            await supabaseAdmin
              .from("product_stocks")
              .update({ quantity: Number(mainStock.quantity) - remainingToDeduct, last_updated: new Date().toISOString() })
              .eq("id", mainStock.id);
          } else {
            await supabaseAdmin
              .from("product_stocks")
              .insert({ product_id: item.productId, location_id: mainWarehouseId, quantity: -remainingToDeduct });
          }
          remainingToDeduct = 0;
        }

        // Edge case: no retail location exists yet — write to first retail location or create record
        if (remainingToDeduct > 0 && retailLocationIds.length > 0) {
          const firstRetailLocId = retailLocationIds[0];
          const { data: existing } = await supabaseAdmin
            .from("product_stocks")
            .select("id, quantity")
            .eq("product_id", item.productId)
            .eq("location_id", firstRetailLocId)
            .maybeSingle();

          if (existing) {
            await supabaseAdmin
              .from("product_stocks")
              .update({ quantity: Number(existing.quantity) - remainingToDeduct, last_updated: new Date().toISOString() })
              .eq("id", existing.id);
          } else {
            await supabaseAdmin
              .from("product_stocks")
              .insert({ product_id: item.productId, location_id: firstRetailLocId, quantity: -remainingToDeduct });
          }
        }
      } else {
        // --- NON-RETAIL: original location logic ---
        const targetLocationIds = assignedLocationIds.length > 0
          ? assignedLocationIds
          : (mainWarehouseId ? [mainWarehouseId] : []);

        if (targetLocationIds.length > 0) {
          const { data: locationStocks } = await supabaseAdmin
            .from("product_stocks")
            .select("id, quantity")
            .eq("product_id", item.productId)
            .in("location_id", targetLocationIds)
            .gt("quantity", 0)
            .order("quantity", { ascending: false });

          for (const stockRec of locationStocks ?? []) {
            if (remainingToDeduct <= 0) break;
            const deduct = Math.min(stockRec.quantity, remainingToDeduct);
            await supabaseAdmin
              .from("product_stocks")
              .update({ quantity: stockRec.quantity - deduct })
              .eq("id", stockRec.id);
            remainingToDeduct -= deduct;
          }

          if (remainingToDeduct > 0) {
            const targetLocationId = targetLocationIds[0];
            const { data: existingStock } = await supabaseAdmin
              .from("product_stocks")
              .select("id, quantity")
              .eq("product_id", item.productId)
              .eq("location_id", targetLocationId)
              .maybeSingle();

            if (existingStock) {
              await supabaseAdmin
                .from("product_stocks")
                .update({ quantity: Number(existingStock.quantity) - remainingToDeduct, last_updated: new Date().toISOString() })
                .eq("id", existingStock.id);
            } else {
              await supabaseAdmin
                .from("product_stocks")
                .insert({ product_id: item.productId, location_id: targetLocationId, quantity: -remainingToDeduct });
            }
          }
        }
      }
    }));

    // 9.5 Process Returns if provided
    const returnLocationId = isRetailInvoice
      ? (retailLocationIds[0] || mainWarehouseId)
      : (assignedLocationIds[0] || mainWarehouseId);

    if (val.returnItems && val.returnItems.length > 0 && returnLocationId) {
      for (let idx = 0; idx < val.returnItems.length; idx++) {
        const rItem = val.returnItems[idx];
        const return_number = `RET-${Date.now().toString().slice(-6)}-${idx + 1}`;
        const return_reason = rItem.reason
          ? `[${invoiceNo}] ${rItem.reason}`
          : `[${invoiceNo}] Return from invoice creation`;

        // Create Return Record
        await supabaseAdmin
          .from("inventory_returns")
          .insert({
            return_number,
            product_id: rItem.productId,
            location_id: returnLocationId,
            business_id: resolvedBusinessId,
            customer_id: val.customerId,
            quantity: rItem.quantity,
            return_type: rItem.returnType,
            reason: return_reason,
            returned_by: val.salesRepId,
            status: "Completed",
          });

        // Adjust Stock: Reduce Good Stock (for item exchanged out) & Increase Damaged Stock (for damaged item received)
        const { data: existingStock } = await supabaseAdmin
          .from("product_stocks")
          .select("id, quantity, damaged_quantity")
          .eq("product_id", rItem.productId)
          .eq("location_id", returnLocationId)
          .maybeSingle();

        const isDamageReturn = rItem.returnType !== "Good";

        if (existingStock) {
          await supabaseAdmin
            .from("product_stocks")
            .update({
              quantity: Number(existingStock.quantity || 0) - Number(rItem.quantity),
              damaged_quantity: isDamageReturn
                ? Number(existingStock.damaged_quantity || 0) + Number(rItem.quantity)
                : Number(existingStock.damaged_quantity || 0),
            })
            .eq("id", existingStock.id);
        } else {
          await supabaseAdmin.from("product_stocks").insert({
            product_id: rItem.productId,
            location_id: returnLocationId,
            quantity: -Number(rItem.quantity),
            damaged_quantity: isDamageReturn ? Number(rItem.quantity) : 0,
            last_updated: new Date().toISOString(),
          });
        }

        const { data: product } = await supabaseAdmin
          .from("products")
          .select("name, stock_quantity, damaged_quantity")
          .eq("id", rItem.productId)
          .single();

        if (product) {
          await supabaseAdmin
            .from("products")
            .update({
              stock_quantity: Number(product.stock_quantity || 0) - Number(rItem.quantity),
              damaged_quantity: isDamageReturn
                ? Number(product.damaged_quantity || 0) + Number(rItem.quantity)
                : Number(product.damaged_quantity || 0),
            })
            .eq("id", rItem.productId);
        }

        if (product) {
          // Record in Transaction History
          await supabaseAdmin.from("account_transactions").insert({
            transaction_type: "INVENTORY_RETURN",
            description: `Return during invoice creation (${rItem.returnType}): ${rItem.quantity} units of ${product.name}. Invoice: ${invoiceNo}`,
            amount: 0,
            transaction_date: new Date().toISOString(),
            business_id: resolvedBusinessId,
            metadata: {
              product_id: rItem.productId,
              quantity: rItem.quantity,
              type: rItem.returnType,
              invoice_no: invoiceNo,
            },
          });
        }
      }
    }

    // 9.6 Walk-in good returns: back into shop stock, value already taken off grandTotal.
    // Tagged with the bill number so the bill shows them; [WALKIN_RETURN] marks that
    // the bill lines were NOT reduced (the value was deducted from the total instead).
    if (val.goodReturns && val.goodReturns.length > 0 && returnLocationId) {
      const stamp = Date.now().toString().slice(-6);
      for (let idx = 0; idx < val.goodReturns.length; idx++) {
        const g = val.goodReturns[idx];
        const value = Math.round(g.total * 100) / 100;
        const insertReturn = (no: string) =>
          supabaseAdmin.from("inventory_returns").insert({
            return_number: no,
            product_id: g.productId,
            location_id: returnLocationId,
            business_id: resolvedBusinessId,
            customer_id: val.customerId,
            quantity: g.quantity,
            return_type: "Good",
            reason: `[${invoiceNo}] [WALKIN_RETURN] Walk-in good return [PRICE:${g.unitPrice}] [CREDIT:${value}]${g.fromInvoiceId ? ` [FROM_INV_ID:${g.fromInvoiceId}]` : ""}`,
            returned_by: val.salesRepId,
            status: "Completed",
          });
        let { error: grErr } = await insertReturn(`RET-${stamp}-W${idx + 1}`);
        if (grErr?.code === "23505") ({ error: grErr } = await insertReturn(`RET-${Date.now().toString().slice(-7)}-W${idx + 1}`));
        if (grErr) console.error("[invoices] walk-in return insert failed:", grErr);

        const { data: locStock } = await supabaseAdmin
          .from("product_stocks")
          .select("id, quantity")
          .eq("product_id", g.productId)
          .eq("location_id", returnLocationId)
          .maybeSingle();
        if (locStock) {
          await supabaseAdmin
            .from("product_stocks")
            .update({ quantity: Number(locStock.quantity || 0) + g.quantity, last_updated: new Date().toISOString() })
            .eq("id", locStock.id);
        } else {
          await supabaseAdmin.from("product_stocks").insert({
            product_id: g.productId,
            location_id: returnLocationId,
            quantity: g.quantity,
            damaged_quantity: 0,
            last_updated: new Date().toISOString(),
          });
        }

        const { data: prod } = await supabaseAdmin
          .from("products")
          .select("name, stock_quantity")
          .eq("id", g.productId)
          .maybeSingle();
        if (prod) {
          await supabaseAdmin
            .from("products")
            .update({ stock_quantity: Number(prod.stock_quantity || 0) + g.quantity })
            .eq("id", g.productId);
          await supabaseAdmin.from("account_transactions").insert({
            transaction_type: "INVENTORY_RETURN",
            description: `Walk-in good return: ${g.quantity} units of ${prod.name} (LKR ${value.toLocaleString()}) on ${invoiceNo}`,
            amount: 0,
            transaction_date: new Date().toISOString(),
            business_id: resolvedBusinessId,
            metadata: { product_id: g.productId, quantity: g.quantity, type: "Good", invoice_no: invoiceNo, value },
          });
        }
      }
    }

    // 10. Save Activity Record (non-critical — never fail the whole request)
    let activityRecordId: string | null = null;
    try {
      const businessName = resolvedBusinessId
        ? (BUSINESS_NAMES as Record<string, string>)[resolvedBusinessId] ?? "Unknown Business"
        : null;

      // Determine portal and action_type from businessId
      const isRetail = resolvedBusinessId === BUSINESS_IDS.CHAMPIKA_RETAIL;
      const portal = resolvedBusinessId ? "office" : "rep";
      const actionType = isRetail
        ? "retail_invoice"
        : resolvedBusinessId
        ? "distribution_invoice"
        : "rep_order";
      const recordType = isRetail
        ? "Retail Invoice"
        : resolvedBusinessId
        ? "Distribution Invoice"
        : "Rep Order";

      // Server-side fallback: if the frontend didn't send performer info,
      // look it up from the profiles table using salesRepId.
      let performedByName = val.performedByName ?? null;
      let performedByEmail = val.performedByEmail ?? null;
      if (!performedByName && val.salesRepId) {
        const { data: profile } = await supabaseAdmin
          .from("profiles")
          .select("full_name, email")
          .eq("id", val.salesRepId)
          .maybeSingle();
        if (profile) {
          performedByName = profile.full_name ?? null;
          performedByEmail = profile.email ?? performedByEmail;
        }
      }

      const { data: actRec, error: actRecError } = await supabaseAdmin.from("activity_records").insert({
        portal,
        business_id: resolvedBusinessId,
        business_name: businessName,
        action_type: actionType,
        record_type: recordType,
        entity_type: "invoice",
        entity_id: invoiceData.id,
        entity_no: manualRef || invoiceNo,
        customer_id: val.customerId,
        customer_name: customer?.shop_name ?? null,
        amount: val.grandTotal,
        performed_by_id: val.salesRepId,
        performed_by_name: performedByName,
        performed_by_email: performedByEmail,
        metadata: {
          invoiceNo,
          orderId,
          grandTotal: val.grandTotal,
          paidAmount: val.paidAmount,
          paymentStatus: val.paymentStatus,
          orderStatus: val.orderStatus,
          itemCount: val.items.length,
        },
      }).select("id").single();

      if (actRecError) {
        console.error("Activity record (invoice) DB error:", actRecError.message, actRecError.code);
      }
      activityRecordId = actRec?.id ?? null;
    } catch (actErr) {
      console.error("Activity record (invoice) failed (non-critical):", actErr);
    }

    // 11. Trigger inter-branch billing for Champika Retail or Distribution invoices
    //     that are created directly as Delivered (not via the order status-change flow).
    if (
      val.orderStatus === "Delivered" &&
      resolvedBusinessId &&
      (resolvedBusinessId === BUSINESS_IDS.CHAMPIKA_RETAIL ||
        resolvedBusinessId === BUSINESS_IDS.CHAMPIKA_DISTRIBUTION)
    ) {
      const invoiceProductIds = val.items.map((i) => i.productId);
      const returnProductIds = [...(val.returnItems || []), ...(val.goodReturns || [])].map((r: any) => r.productId).filter(Boolean);
      const allProductIds = [...new Set([...invoiceProductIds, ...returnProductIds])];
      const triggerBusinessId = resolvedBusinessId;
      // Rebuilding the monthly agency bill is slow and the user doesn't need to wait for it,
      // so run it after the response is sent.
      after(async () => {
        try {
          await triggerAgencyBillsForInvoice(triggerBusinessId, allProductIds);
        } catch (err) {
          console.error("[InterBranch] trigger failed (non-critical):", err);
        }
      });
    }

    return NextResponse.json(
      {
        message: "Order created successfully",
        invoiceNo: invoiceNo,
        manualInvoiceNo: manualRef,
        orderId: orderId,
        data: invoiceData,
        activityRecordId,
      },
      { status: 201 },
    );
  } catch (error: any) {
    // Failed before the invoice was made: remove the half bill (order, items, commission, FIFO)
    if (halfSavedOrderId) {
      try {
        await undoHalfSavedOrder(halfSavedOrderId);
      } catch (undoErr) {
        console.error("Could not undo half-saved order", halfSavedOrderId, undoErr);
      }
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 },
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
