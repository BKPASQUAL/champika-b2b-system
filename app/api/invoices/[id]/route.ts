import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { isPlaceholderProduct, placeholderUnitCost } from "@/lib/placeholder-product";
import { getSerialsByOrderItem } from "@/lib/order-serials";
import { z } from "zod";
import { BUSINESS_NAMES, BUSINESS_IDS } from "@/app/config/business-constants";
import { checkCustomerOverdueStatus, markCustomerUnlockAsUsed, isSingleUseUnlock } from "@/lib/customer-overdue";

// --- Validation Schemas ---
const invoiceItemSchema = z.object({
  productId: z.string(),
  sku: z.string().optional().nullable(),
  productName: z.string().optional().nullable(),
  customName: z.string().optional().nullable(), // undefined = keep existing
  quantity: z.number().min(1),
  freeQuantity: z.number().default(0),
  unit: z.string().optional().nullable(),
  mrp: z.number(),
  unitPrice: z.number(),
  // ✅ Discount Fields
  discountPercent: z.number().default(0),
  discountAmount: z.number().default(0),
  total: z.number(),
});

const updateInvoiceSchema = z.object({
  customerId: z.string().min(1),
  salesRepId: z.string().min(1),
  invoiceDate: z.string(),
  orderStatus: z.string(),
  items: z.array(invoiceItemSchema).min(1),
  grandTotal: z.number(),
  extraDiscountPercent: z.number().default(0),
  extraDiscountAmount: z.number().default(0),
  paymentMethod: z.string().optional().nullable(),
  cashDiscountPercent: z.number().optional().default(0),
  cashDiscountAmount: z.number().optional().default(0),
  notes: z.string().optional().nullable(),
  manual_invoice_no: z.string().optional().nullable(),
  userId: z.string().optional().nullable(),
  isDraft: z.boolean().optional(),
  changeReason: z.string().optional().nullable(),
  isIncorrect: z.boolean().optional(),
  paidAmount: z.number().optional().nullable(),
  unlockToken: z.string().optional().nullable(),
});

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const withCost = new URL(request.url).searchParams.get("withCost") === "1";

  try {
    // 1. Fetch Invoice & Customer Details
    const { data: invoice, error: invError } = await supabaseAdmin
      .from("invoices")
      .select(
        `
        *,
        customers (
          id,
          shop_name,
          owner_name,
          phone,
          address
        ),
        orders (
          id,
          sales_rep_id,
          created_by,
          business_id,
          status,
          order_date,
          notes,
          extra_discount_percent,
          extra_discount_amount,
          profiles!orders_sales_rep_id_fkey (
            full_name,
            phone
          ),
          creator:profiles!orders_created_by_fkey (
            full_name,
            email
          )
        )
      `,
      )
      .eq("id", id)
      .maybeSingle();

    if (invError) {
      console.error("Invoice fetch error:", invError);
      return NextResponse.json({ error: invError.message }, { status: 500 });
    }
    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    // 2. Fetch Order Items with FULL Product Details
    // (items, serials, payments and returns only need the invoice, so they load in parallel)
    const itemsQuery = supabaseAdmin
      .from("order_items")
      .select(
        `
        *,
        products (
          id,
          name,
          sku,
          mrp,
          selling_price,
          stock_quantity,
          unit_of_measure,
          description,
          category,
          brand,
          model_type,
          size_spec,
          supplier_name,
          retail_only,
          retail_price
        )
      `,
      )
      .eq("order_id", invoice.order_id);

    const serialsPromise = getSerialsByOrderItem(invoice.order_id);

    // 3. Fetch Payments
    const paymentsQuery = supabaseAdmin
      .from("payments")
      .select("*")
      .eq("invoice_id", id)
      .order("payment_date", { ascending: false });

    // 4. Fetch Returns linked to this invoice (tagged via reason containing invoice_no or inter-branch)
    const invoiceNo = invoice.invoice_no || "";
    const isInterBranch =
      invoice.orders?.is_inter_branch ||
      /^(OR-RE|OR-DI|RE|DI|SI-RE|SI-DI)-\d{4}-\d{2}$/i.test(invoiceNo);

    const fetchReturns = async (): Promise<any[]> => {
    let returnsRaw: any[] = [];
    if (isInterBranch) {
      const match = invoiceNo.match(/^(OR-RE|OR-DI|RE|DI|SI-RE|SI-DI)-(\d{4})-(\d{2})$/i);
      if (match) {
        const prefix = match[1].toUpperCase();
        const year = parseInt(match[2], 10);
        const month = parseInt(match[3], 10);
        const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
        const nextMonthYear = month === 12 ? year + 1 : year;
        const nextMonthNum = month === 12 ? 1 : month + 1;
        const nextMonthStart = `${nextMonthYear}-${String(nextMonthNum).padStart(2, "0")}-01`;

        const isDistribution = prefix.endsWith("-DI") || prefix === "DI";
        const targetBusinessId = isDistribution
          ? BUSINESS_IDS.CHAMPIKA_DISTRIBUTION
          : BUSINESS_IDS.CHAMPIKA_RETAIL;

        let agencyName = "Wireman";
        if (prefix.startsWith("SI")) agencyName = "Sierra";
        else if (prefix.startsWith("OR")) agencyName = "Orange";

        const { data: ibReturns } = await supabaseAdmin
          .from("inventory_returns")
          .select(`
            id,
            product_id,
            quantity,
            reason,
            return_type,
            created_at,
            products!inner (
              id,
              name,
              sku,
              unit_of_measure,
              selling_price,
              cost_price,
              supplier_name
            )
          `)
          .eq("business_id", targetBusinessId)
          .ilike("products.supplier_name", `%${agencyName}%`)
          .gte("created_at", startDate)
          .lt("created_at", nextMonthStart)
          .order("created_at", { ascending: false });

        returnsRaw = ibReturns || [];
      }
    } else {
      const { data: standardReturns } = await supabaseAdmin
        .from("inventory_returns")
        .select(`
          id,
          product_id,
          quantity,
          reason,
          return_type,
          created_at,
          products (
            id,
            name,
            sku,
            unit_of_measure,
            selling_price,
            cost_price
          )
        `)
        .ilike("reason", `%${invoiceNo}%`);
      returnsRaw = standardReturns || [];
    }
    return returnsRaw;
    };

    const [
      { data: items, error: itemsError },
      serialsByItem,
      { data: payments, error: paymentsError },
      returnsRaw,
    ] = await Promise.all([itemsQuery, serialsPromise, paymentsQuery, fetchReturns()]);

    if (itemsError) throw itemsError;
    if (paymentsError) throw paymentsError;

    const returns = returnsRaw.map((r: any) => {
      const unitPrice = isInterBranch
        ? Number(r.products?.cost_price || r.products?.selling_price || 0)
        : Number(r.products?.selling_price || 0);
      // Walk-in good returns keep the price/value entered at the counter
      const reason: string = r.reason || "";
      const walkIn = reason.includes("[WALKIN_RETURN]");
      const tagPrice = reason.match(/\[PRICE:([\d.]+)\]/);
      const tagCredit = reason.match(/\[CREDIT:([\d.]+)\]/);
      const qty = Number(r.quantity) || 0;
      const price = walkIn && tagPrice ? parseFloat(tagPrice[1]) : unitPrice;
      return {
        id: r.id,
        productId: r.product_id,
        productName: r.products?.name || "Unknown",
        sku: r.products?.sku || "",
        unit: r.products?.unit_of_measure || "Unit",
        quantity: r.quantity,
        returnType: r.return_type || "Good",
        price,
        totalValue: walkIn && tagCredit ? parseFloat(tagCredit[1]) : qty * price,
        walkIn,
        createdAt: r.created_at,
      };
    });

    const returnsTotal = returns.reduce((sum: number, r: any) => sum + r.totalValue, 0);

    // 5. Parse Payment Method & Cash Discount metadata from notes
    const rawNotes = invoice.orders?.notes || "";
    let paymentMethod = "";
    let cashDiscountPercent = 0;
    let cashDiscountAmount = 0;

    const pmMatch = rawNotes.match(/\[PAYMENT_METHOD:([^\]]+)\]/);
    if (pmMatch) paymentMethod = pmMatch[1];

    const cdpMatch = rawNotes.match(/\[CASH_DISCOUNT_PERCENT:([\d.]+)\]/);
    if (cdpMatch) cashDiscountPercent = parseFloat(cdpMatch[1]);

    const cdaMatch = rawNotes.match(/\[CASH_DISCOUNT_AMOUNT:([\d.]+)\]/);
    if (cdaMatch) cashDiscountAmount = parseFloat(cdaMatch[1]);

    const printFormat = /\[PRINT_FORMAT:MRP\]/.test(rawNotes) ? "MRP" : "STANDARD";

    const cleanNotes = rawNotes
      .replace(/\[PRINT_FORMAT:[^\]]+\]/g, "")
      .replace(/\[PAYMENT_METHOD:[^\]]+\]/g, "")
      .replace(/\[CASH_DISCOUNT_PERCENT:[\d.]+\]/g, "")
      .replace(/\[CASH_DISCOUNT_AMOUNT:[\d.]+\]/g, "")
      .trim();

    // Construct Response
    const fullInvoice = {
      id: invoice.id,
      orderId: invoice.order_id,
      invoiceNo: invoice.invoice_no,
      manualInvoiceNo: invoice.manual_invoice_no || "",
      date: invoice.orders?.order_date
        ? new Date(invoice.orders.order_date).toISOString().split("T")[0]
        : invoice.created_at.split("T")[0],
      customerId: invoice.customer_id,
      salesRepId: invoice.orders?.sales_rep_id,
      salesRepPhone: invoice.orders?.profiles?.phone || "",
      businessId: invoice.orders?.business_id || invoice.business_id || null,
      createdAt: invoice.created_at,
      orderStatus: invoice.orders?.status,
      notes: cleanNotes,
      printFormat,
      paymentMethod,
      cashDiscountPercent,
      cashDiscountAmount,
      grandTotal: invoice.total_amount,
      paidAmount: invoice.paid_amount,
      dueDate: invoice.due_date || null,
      isIncorrect: invoice.is_incorrect || false,
      isAudited: invoice.is_audited || false,

      // Extra Discount
      extraDiscountPercent: invoice.orders?.extra_discount_percent || 0,
      extraDiscountAmount: invoice.orders?.extra_discount_amount || 0,

      // Customer Info
      customer: {
        id: invoice.customer_id || null,
        shop: invoice.customers?.shop_name || "",
        name: invoice.customers?.owner_name || "",
        phone: invoice.customers?.phone || "",
        address: invoice.customers?.address || "",
      },
      createdBy: invoice.orders?.creator?.full_name || invoice.orders?.creator?.email || null,
      salesRep: invoice.orders?.business_id === BUSINESS_IDS.CHAMPIKA_RETAIL
        ? "Champika Hardware - Retail"
        : invoice.orders?.profiles?.full_name || (BUSINESS_NAMES as Record<string, string>)[invoice.orders?.business_id] || "Direct Sale",
      totals: { grandTotal: invoice.total_amount },

      // ✅ ITEMS MAPPING (Including Full Product Details)
      items: items.map((item: any) => ({
        id: item.id,
        productId: item.product_id,
        sku: item.products?.sku || "N/A",

        // Product Identity
        productName: item.custom_name || item.products?.name || "Unknown Product",
        name: item.custom_name || item.products?.name, // Alias for some UIs
        customName: item.custom_name || null,
        originalProductName: item.products?.name || "",
        description: item.products?.description || "",
        category: item.products?.category || "",
        brand: item.products?.brand || "",
        model: item.products?.model_type || "",
        size: item.products?.size_spec || "",
        supplier: item.products?.supplier_name || "",
        retailOnly: item.products?.retail_only || false,
        retailPrice: item.products?.retail_price || null,
        serials: serialsByItem[item.id] || [],

        // Pricing & Qty
        price: item.unit_price,
        unit: item.products?.unit_of_measure || "Unit",
        quantity: item.quantity,
        free: item.free_quantity, // Alias
        freeQuantity: item.free_quantity,

        mrp: item.products?.mrp || 0,
        unitPrice: item.unit_price,

        // Item Discount
        discountPercent: item.discount_percent || 0,
        discountAmount: item.discount_amount || 0,

        total: item.total_price,

        // Saved FIFO cost — only for the admin profit view (?withCost=1)
        ...(withCost && {
          actualUnitCost: item.actual_unit_cost != null ? Number(item.actual_unit_cost) : null,
        }),

        // Stock Context (Current)
        stockAvailable:
          (item.products?.stock_quantity || 0) +
          (item.quantity || 0) +
          (item.free_quantity || 0),
      })),

      // Payments
      payments: payments || [],

      // Returns
      returns,
      returnsTotal,
      // Retail walk-in good returns (value taken off this bill's total)
      walkInReturnsTotal: returns
        .filter((r: any) => r.walkIn)
        .reduce((sum: number, r: any) => sum + r.totalValue, 0),
    };

    return NextResponse.json(fullInvoice);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  try {
    const body = await request.json();

    // Lightweight flag update (e.g. toggling isAudited or isIncorrect)
    if ((typeof body.isAudited === "boolean" || typeof body.isIncorrect === "boolean") && !body.items) {
      const updateData: any = {};
      if (typeof body.isAudited === "boolean") updateData.is_audited = body.isAudited;
      if (typeof body.isIncorrect === "boolean") updateData.is_incorrect = body.isIncorrect;

      const { data: updated, error: flagErr } = await supabaseAdmin
        .from("invoices")
        .update(updateData)
        .eq("id", id)
        .select("id, is_audited, is_incorrect")
        .single();

      if (flagErr) return NextResponse.json({ error: flagErr.message }, { status: 500 });
      return NextResponse.json({
        message: "Audit status updated",
        isAudited: updated.is_audited,
        isIncorrect: updated.is_incorrect,
      });
    }

    const val = updateInvoiceSchema.parse(body);

    // 1. Fetch Current Invoice State (Snapshot for History)
    const { data: currentInvoice, error: invError } = await supabaseAdmin
      .from("invoices")
      .select(
        `
        *,
        orders (*)
      `,
      )
      .eq("id", id)
      .single();

    if (invError || !currentInvoice) {
      console.error("Invoice fetch error:", invError);
      return NextResponse.json(
        { error: "Invoice not found or DB error" },
        { status: 404 },
      );
    }

    // -------------------------------------------------------------
    // Customer Overdue Invoicing Block Check (60d Orange/Sierra, 90d Others)
    // ONLY enforced for Champika Hardware Distribution and Sales Rep portals.
    // Retail, Sierra, Orange, Wireman, and Walk-in customers are EXEMPT.
    // -------------------------------------------------------------
    const invoiceOrder = Array.isArray(currentInvoice.orders) ? currentInvoice.orders[0] : currentInvoice.orders;
    const invoiceBusinessId = body.businessId || invoiceOrder?.business_id || currentInvoice.business_id || null;
    const isDistribution = invoiceBusinessId === BUSINESS_IDS.CHAMPIKA_DISTRIBUTION;
    const isOrangeAgency = invoiceBusinessId === BUSINESS_IDS.ORANGE_AGENCY;
    const isRepPortal =
      body.performedByRole === "rep" ||
      body.source === "rep" ||
      (!invoiceBusinessId && Boolean(val.salesRepId || currentInvoice.sales_rep_id));

    // Edits made while reconciling a delivery (bill already dispatched) are corrections,
    // not new credit — office users must be able to save them even for blocked customers.
    const isReconciliationEdit = body.fromReconciliation === true;

    let overdueStatus: any = null;
    if ((isDistribution || isOrangeAgency || isRepPortal) && !isReconciliationEdit) {
      const requesterUserId = val.salesRepId || body.userId || body.performedById || null;
      overdueStatus = await checkCustomerOverdueStatus(val.customerId, {
        userId: requesterUserId,
        userRole: body.performedByRole || undefined,
        businessId: invoiceBusinessId,
        isRep: isRepPortal,
      });
      if (overdueStatus?.isBlocked) {
        return NextResponse.json(
          {
            error:
              overdueStatus.blockReason ||
              "Invoice update blocked: Customer has 60+ days overdue bills. Please settle bills or request Admin unlock.",
            isCustomerBlocked: true,
            overdueDetails: overdueStatus,
          },
          { status: 403 }
        );
      }
    }

    // Pre-compute the final paid amount once — used in both invoice update and customer balance sections.
    // If the caller provides an explicit paidAmount (e.g. retail edit), use it capped at grandTotal.
    // Otherwise fall back to the existing auto-detection logic (within-100 threshold = fully paid).
    const oldPaid = Number(currentInvoice.paid_amount) || 0;
    let computedFinalPaid: number;
    if (val.paidAmount !== null && val.paidAmount !== undefined) {
      computedFinalPaid = Math.min(Math.max(0, Number(val.paidAmount)), val.grandTotal);
    } else {
      const autoFullyPaid = (val.grandTotal - oldPaid) < 100;
      computedFinalPaid = autoFullyPaid ? val.grandTotal : oldPaid;
    }
    const computedIsFullyPaid = (val.grandTotal - computedFinalPaid) < 100;
    const computedAdjustedPaid = computedIsFullyPaid ? val.grandTotal : computedFinalPaid;
    const computedStatus =
      computedAdjustedPaid <= 0 ? "Unpaid" : computedIsFullyPaid ? "Paid" : "Partial";

    // Duplicate manual invoice number check — only if the value is being changed.
    // Skipping when unchanged prevents false conflicts when duplicate invoices share
    // the same manual_invoice_no.
    const existingManualNo = currentInvoice.manual_invoice_no || "";
    if (val.manual_invoice_no && val.manual_invoice_no !== existingManualNo) {
      const { data: dup } = await supabaseAdmin
        .from("invoices")
        .select("invoice_no")
        .eq("manual_invoice_no", val.manual_invoice_no)
        .neq("id", id)
        .maybeSingle();
      if (dup) {
        return NextResponse.json(
          { error: `Manual invoice number "${val.manual_invoice_no}" is already used by invoice ${dup.invoice_no}. Please use a unique reference number.` },
          { status: 409 }
        );
      }
    }

    // 2. Fetch Items Separately for Snapshot
    const { data: currentItems } = await supabaseAdmin
      .from("order_items")
      .select("*")
      .eq("order_id", currentInvoice.order_id);

    // 3. Save Snapshot to History (runs alongside the revert steps below)
    const saveHistory = async () => {
      if (!val.userId) return;
      const snapshotData = {
        ...currentInvoice,
        items: currentItems,
      };

      await supabaseAdmin.from("invoice_history").insert({
        invoice_id: id,
        previous_data: snapshotData,
        changed_by: val.userId,
        change_reason: val.changeReason || "Updated details",
      });
    };

    // 4. Prepare Updates
    const newStatus = val.isDraft ? "Pending" : val.orderStatus;

    // --- REVERT OLD STOCK & BALANCE ---

    // A. Revert Customer Balance
    const revertCustomerBalance = async () => {
      const { data: customer } = await supabaseAdmin
        .from("customers")
        .select("outstanding_balance")
        .eq("id", currentInvoice.customer_id)
        .single();

      if (customer) {
        const revertedBalance =
          (customer.outstanding_balance || 0) - currentInvoice.total_amount;
        await supabaseAdmin
          .from("customers")
          .update({ outstanding_balance: revertedBalance })
          .eq("id", currentInvoice.customer_id);
      }
    };

    // B. Revert Stock (Global + Location)
    const revertStock = async () => {
    if (currentItems) {
      // Fetch the original rep's assigned locations so we can restore location stock
      const originalRepId = (currentInvoice.orders as any)?.sales_rep_id;
      let originalLocationIds: string[] = [];
      if (originalRepId) {
        const { data: origAssignments } = await supabaseAdmin
          .from("location_assignments")
          .select("location_id")
          .eq("user_id", originalRepId);
        originalLocationIds = origAssignments?.map((a: any) => a.location_id) ?? [];
      }

      // Fetch Main Warehouse ID as fallback if no locations resolved
      if (originalLocationIds.length === 0) {
        const { data: mainLoc } = await supabaseAdmin
          .from("locations")
          .select("id")
          .is("business_id", null)
          .eq("name", "Main Warehouse")
          .maybeSingle();
        if (mainLoc?.id) {
          originalLocationIds = [mainLoc.id];
        } else {
          const { data: anyLoc } = await supabaseAdmin
            .from("locations")
            .select("id")
            .limit(1)
            .maybeSingle();
          if (anyLoc?.id) {
            originalLocationIds = [anyLoc.id];
          }
        }
      }

      // One pass per product (quantities summed); different products run in parallel
      const revertQty = new Map<string, number>();
      for (const ci of currentItems) {
        revertQty.set(ci.product_id, (revertQty.get(ci.product_id) || 0) + ci.quantity + (ci.free_quantity || 0));
      }

      await Promise.all(Array.from(revertQty.entries()).map(async ([product_id, totalQty]) => {
        const item = { product_id };

        // Restore global stock
        const { data: prod } = await supabaseAdmin
          .from("products")
          .select("stock_quantity")
          .eq("id", item.product_id)
          .single();

        if (prod) {
          await supabaseAdmin
            .from("products")
            .update({ stock_quantity: prod.stock_quantity + totalQty })
            .eq("id", item.product_id);
        }

        // Restore location stock — add quantity back to the location that had the most stock
        // (mirrors the "highest stock first" deduction used during invoice creation/edit)
        if (originalLocationIds.length > 0) {
          const { data: locationStocks } = await supabaseAdmin
            .from("product_stocks")
            .select("id, quantity")
            .eq("product_id", item.product_id)
            .in("location_id", originalLocationIds)
            .order("quantity", { ascending: false });

          if (locationStocks && locationStocks.length > 0) {
            // Restore all to the highest-stocked location (the one that was deducted first)
            await supabaseAdmin
              .from("product_stocks")
              .update({ quantity: locationStocks[0].quantity + totalQty })
              .eq("id", locationStocks[0].id);
          } else {
            await supabaseAdmin
              .from("product_stocks")
              .insert({
                product_id: item.product_id,
                location_id: originalLocationIds[0],
                quantity: totalQty,
              });
          }
        }
      }));

      // C. Delete Old Items
      await supabaseAdmin
        .from("order_items")
        .delete()
        .eq("order_id", currentInvoice.order_id);
    }
    };

    await Promise.all([saveHistory(), revertCustomerBalance(), revertStock()]);

    // --- APPLY NEW DATA ---

    // Clean old payment tags from notes if any
    let updatedNotes = val.notes || (currentInvoice.orders as any)?.notes || "";
    if (val.paymentMethod) {
      const cleanBase = updatedNotes
        .replace(/\[PAYMENT_METHOD:[^\]]+\]/g, "")
        .replace(/\[CASH_DISCOUNT_PERCENT:[\d.]+\]/g, "")
        .replace(/\[CASH_DISCOUNT_AMOUNT:[\d.]+\]/g, "")
        .trim();

      const pmTag = `[PAYMENT_METHOD:${val.paymentMethod}]`;
      const cdpTag = val.cashDiscountPercent ? `[CASH_DISCOUNT_PERCENT:${val.cashDiscountPercent}]` : "";
      const cdaTag = val.cashDiscountAmount ? `[CASH_DISCOUNT_AMOUNT:${val.cashDiscountAmount}]` : "";

      updatedNotes = `${pmTag}${cdpTag}${cdaTag}${cleanBase ? "\n" + cleanBase : ""}`;
    }

    // Keep the MRP bill format when the invoice is edited (edit forms don't send the tag back)
    const storedNotes = (currentInvoice.orders as any)?.notes || "";
    if (/\[PRINT_FORMAT:MRP\]/.test(storedNotes) && !/\[PRINT_FORMAT:MRP\]/.test(updatedNotes)) {
      updatedNotes = `[PRINT_FORMAT:MRP]${updatedNotes}`;
    }

    // Update Order (runs together with the invoice update below)
    const orderUpdate = supabaseAdmin
      .from("orders")
      .update({
        customer_id: val.customerId,
        sales_rep_id: val.salesRepId,
        order_date: val.invoiceDate,
        status: newStatus,
        total_amount: val.grandTotal,
        notes: updatedNotes,
        // ✅ Update Extra Discount
        extra_discount_percent: val.extraDiscountPercent,
        extra_discount_amount: val.extraDiscountAmount,
      })
      .eq("id", currentInvoice.order_id);

    // Update Invoice
    const invoiceUpdateFields: any = {
      customer_id: val.customerId,
      total_amount: val.grandTotal,
      paid_amount: computedAdjustedPaid,
      status: computedStatus,
      ...(val.manual_invoice_no !== undefined && { manual_invoice_no: val.manual_invoice_no }),
      ...(val.isIncorrect !== undefined && { is_incorrect: val.isIncorrect }),
    };

    if (computedIsFullyPaid) {
      invoiceUpdateFields.is_incorrect = false;
    }

    await Promise.all([
      orderUpdate,
      supabaseAdmin
        .from("invoices")
        .update(invoiceUpdateFields)
        .eq("id", id),
    ]);

    // Consume One-Time Customer Unlock if update was made under authorization
    if (overdueStatus?.activeUnlock?.id && isSingleUseUnlock(overdueStatus.activeUnlock.unlockType)) {
      try {
        await markCustomerUnlockAsUsed(overdueStatus.activeUnlock.id, id, overdueStatus.activeUnlock.unlockType);
      } catch (unlockErr) {
        console.error("Warning marking customer unlock as used on invoice update:", unlockErr);
      }
    }

    // Build historical cost map from old items (preserves original cost for unchanged products)
    const oldCostMap: Record<string, number> = {};
    if (currentItems) {
      for (const ci of currentItems) {
        if (ci.actual_unit_cost != null && !oldCostMap[ci.product_id]) {
          oldCostMap[ci.product_id] = Number(ci.actual_unit_cost);
        }
      }
    }

    // Fetch current cost for any newly added products not in the old items
    const newProductIds = val.items
      .map((i) => i.productId)
      .filter((pid) => oldCostMap[pid] == null);

    const freshCostMap: Record<string, number> = {};
    if (newProductIds.length > 0) {
      const { data: productCosts } = await supabaseAdmin
        .from("products")
        .select("id, actual_cost_price, cost_price")
        .in("id", newProductIds);

      if (productCosts) {
        for (const p of productCosts) {
          freshCostMap[p.id] =
            Number(p.actual_cost_price) || Number(p.cost_price) || 0;
        }
      }
    }

    // Insert New Items (with actual_unit_cost preserved/fetched)
    // Keep existing custom names when the editing page doesn't send one
    const oldCustomNameMap: Record<string, string> = {};
    for (const ci of currentItems || []) {
      if (ci.custom_name) oldCustomNameMap[ci.product_id] = ci.custom_name;
    }

    const newItemsData = val.items.map((item) => {
      const customName =
        item.customName !== undefined
          ? item.customName?.trim() || null
          : oldCustomNameMap[item.productId] ?? null;
      return {
      order_id: currentInvoice.order_id,
      product_id: item.productId,
      // Only send when set, so normal invoices don't depend on the column
      ...(customName ? { custom_name: customName } : {}),
      quantity: item.quantity,
      free_quantity: item.freeQuantity,
      unit_price: item.unitPrice,
      total_price: item.total,
      commission_earned: 0,
      discount_percent: item.discountPercent,
      discount_amount: item.discountAmount,
      actual_unit_cost: isPlaceholderProduct(item.productId)
        ? placeholderUnitCost(item)
        : oldCostMap[item.productId] ?? freshCostMap[item.productId] ?? 0,
      };
    });

    const { error: insertError } = await supabaseAdmin
      .from("order_items")
      .insert(newItemsData);

    if (insertError) throw insertError;

    // ------------------------------------------------------------------
    // Deduct New Stock (Global & Location Specific)
    // ------------------------------------------------------------------

    // 1. Get ALL assigned locations for the user
    const { data: assignments } = await supabaseAdmin
      .from("location_assignments")
      .select("location_id")
      .eq("user_id", val.salesRepId);

    const assignedLocationIds = assignments
      ? assignments.map((a) => a.location_id)
      : [];

    // Fetch Main Warehouse ID as fallback if no assignments exist
    let mainWarehouseId: string | null = null;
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

    // One pass per product (quantities summed); different products run in parallel
    const deductQty = new Map<string, number>();
    for (const it of val.items) {
      deductQty.set(it.productId, (deductQty.get(it.productId) || 0) + it.quantity + it.freeQuantity);
    }

    await Promise.all(Array.from(deductQty.entries()).map(async ([productId, totalQty]) => {
      const item = { productId };

      // 2. Deduct Global Stock
      const { data: prod } = await supabaseAdmin
        .from("products")
        .select("stock_quantity")
        .eq("id", item.productId)
        .single();

      if (prod) {
        await supabaseAdmin
          .from("products")
          .update({
            stock_quantity: prod.stock_quantity - totalQty,
          })
          .eq("id", item.productId);
      }

      // 3. Deduct Location Stock
      {
        let remainingToDeduct = totalQty;
        const targetLocationIds = assignedLocationIds.length > 0
          ? assignedLocationIds
          : (mainWarehouseId ? [mainWarehouseId] : []);

        if (targetLocationIds.length > 0) {
          const { data: locationStocks } = await supabaseAdmin
            .from("product_stocks")
            .select("id, location_id, quantity")
            .eq("product_id", item.productId)
            .in("location_id", targetLocationIds)
            .gt("quantity", 0)
            .order("quantity", { ascending: false });

          if (locationStocks) {
            for (const stockRec of locationStocks) {
              if (remainingToDeduct <= 0) break;

              const available = stockRec.quantity;
              const deduct = Math.min(available, remainingToDeduct);

              await supabaseAdmin
                .from("product_stocks")
                .update({
                  quantity: available - deduct,
                })
                .eq("id", stockRec.id);

              remainingToDeduct -= deduct;
            }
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
                .update({
                  quantity: Number(existingStock.quantity) - remainingToDeduct,
                  last_updated: new Date().toISOString(),
                })
                .eq("id", existingStock.id);
            } else {
              await supabaseAdmin
                .from("product_stocks")
                .insert({
                  product_id: item.productId,
                  location_id: targetLocationId,
                  quantity: -remainingToDeduct,
                });
            }
          }
        }
      }
    }));

    // Update Customer Balance (Add new total)
    const { data: currentCustomer } = await supabaseAdmin
      .from("customers")
      .select("outstanding_balance")
      .eq("id", val.customerId)
      .single();

    if (currentCustomer) {
      // autoPayCredit = how much more credit the customer gets from the new paid amount vs the old.
      // Formula: newBalance = existingBalance + newGrandTotal - autoPayCredit
      //          = existingBalance + (newGrandTotal - newPaid) [i.e. only the unpaid portion added]
      const autoPayCredit = computedAdjustedPaid - oldPaid;

      await supabaseAdmin
        .from("customers")
        .update({
          outstanding_balance:
            (currentCustomer.outstanding_balance || 0) + val.grandTotal - autoPayCredit,
        })
        .eq("id", val.customerId);
    }

    // Log invoice edit as a Sales transaction so it appears in Transaction History
    const invoiceNo = currentInvoice.invoice_no || id;
    const businessId = currentInvoice.business_id ?? null;
    if (businessId) {
      await supabaseAdmin.from("account_transactions").insert({
        transaction_no: `TXN-EDIT-${Date.now()}`,
        transaction_type: "Sales",
        from_account_id: null,
        to_account_id: null,
        amount: val.grandTotal,
        description: `Invoice Updated: ${invoiceNo}`,
        transaction_date: val.invoiceDate,
        business_id: businessId,
      });
    }

    if (val.unlockToken) {
      try {
        await supabaseAdmin
          .from("invoice_unlock_requests")
          .update({ status: "used", updated_at: new Date().toISOString() })
          .eq("unlock_token", val.unlockToken);
      } catch (e) {}
    }

    return NextResponse.json({ message: "Invoice updated successfully" });
  } catch (error: any) {
    console.error("Update Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  try {
    // 1. Load invoice + order details
    const { data: invoice, error: invError } = await supabaseAdmin
      .from("invoices")
      .select("id, order_id, customer_id, total_amount, paid_amount")
      .eq("id", id)
      .single();

    if (invError || !invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    // 2. Load order items to restore stock
    const { data: orderItems } = await supabaseAdmin
      .from("order_items")
      .select("product_id, quantity, free_quantity")
      .eq("order_id", invoice.order_id);

    // 3. Load rep's location assignments so we can restore location stock
    const { data: order } = await supabaseAdmin
      .from("orders")
      .select("sales_rep_id")
      .eq("id", invoice.order_id)
      .single();

    let locationIds: string[] = [];
    if (order?.sales_rep_id) {
      const { data: assignments } = await supabaseAdmin
        .from("location_assignments")
        .select("location_id")
        .eq("user_id", order.sales_rep_id);
      locationIds = assignments?.map((a: any) => a.location_id) ?? [];
    }

    // Fetch Main Warehouse ID as fallback if no location assignments exist
    if (locationIds.length === 0) {
      const { data: mainLoc } = await supabaseAdmin
        .from("locations")
        .select("id")
        .is("business_id", null)
        .eq("name", "Main Warehouse")
        .maybeSingle();
      if (mainLoc?.id) {
        locationIds = [mainLoc.id];
      } else {
        const { data: anyLoc } = await supabaseAdmin
          .from("locations")
          .select("id")
          .limit(1)
          .maybeSingle();
        if (anyLoc?.id) {
          locationIds = [anyLoc.id];
        }
      }
    }

    // 4. Restore stock for each item
    if (orderItems && orderItems.length > 0) {
      for (const item of orderItems) {
        const totalQty = (item.quantity || 0) + (item.free_quantity || 0);

        // Restore global stock
        const { data: prod } = await supabaseAdmin
          .from("products")
          .select("stock_quantity")
          .eq("id", item.product_id)
          .single();

        if (prod) {
          await supabaseAdmin
            .from("products")
            .update({ stock_quantity: prod.stock_quantity + totalQty })
            .eq("id", item.product_id);
        }

        // Restore location stock
        if (locationIds.length > 0) {
          const { data: locStocks } = await supabaseAdmin
            .from("product_stocks")
            .select("id, quantity")
            .eq("product_id", item.product_id)
            .in("location_id", locationIds)
            .order("quantity", { ascending: false });

          if (locStocks && locStocks.length > 0) {
            await supabaseAdmin
              .from("product_stocks")
              .update({ quantity: locStocks[0].quantity + totalQty })
              .eq("id", locStocks[0].id);
          } else {
            await supabaseAdmin
              .from("product_stocks")
              .insert({
                product_id: item.product_id,
                location_id: locationIds[0],
                quantity: totalQty,
              });
          }
        }
      }
    }

    // 5. Reduce customer outstanding balance by the invoice total
    const { data: customer } = await supabaseAdmin
      .from("customers")
      .select("outstanding_balance")
      .eq("id", invoice.customer_id)
      .single();

    if (customer) {
      await supabaseAdmin
        .from("customers")
        .update({
          outstanding_balance: Math.max(
            0,
            (customer.outstanding_balance || 0) - (invoice.total_amount || 0)
          ),
        })
        .eq("id", invoice.customer_id);
    }

    // 6. Delete related records in order (child tables first)
    await supabaseAdmin.from("payments").delete().eq("invoice_id", id);
    await supabaseAdmin.from("invoice_history").delete().eq("invoice_id", id);
    await supabaseAdmin.from("order_items").delete().eq("order_id", invoice.order_id);
    await supabaseAdmin.from("invoices").delete().eq("id", id);
    await supabaseAdmin.from("orders").delete().eq("id", invoice.order_id);

    return NextResponse.json({ message: "Invoice deleted successfully" });
  } catch (error: any) {
    console.error("Delete Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
