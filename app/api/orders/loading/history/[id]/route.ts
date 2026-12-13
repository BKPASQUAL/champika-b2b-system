// app/api/orders/loading/history/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { z } from "zod";
import { getPayToLorryMark, getPromisedInvoices, getUsedInvoiceIds, PromisedLorryInvoice } from "@/lib/customer-overdue";

const updateLoadingSheetSchema = z.object({
  lorryNumber: z.string().min(1, "Lorry number is required").optional(),
  driverId: z.string().min(1, "Driver is required").optional(),
  helperName: z.string().optional().or(z.literal("")),
  loadingDate: z.string().optional(),
  status: z.enum(["In Transit", "Completed"]).optional(),
});

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // 1. Fetch Loading Sheet & Orders
    const { data: loadingSheet, error } = await supabaseAdmin
      .from("loading_sheets")
      .select(
        `
        id,
        load_id,
        lorry_number,
        driver_id,
        helper_name,
        loading_date,
        status,
        created_at,
        profiles!loading_sheets_driver_id_fkey (
          id,
          full_name,
          email,
          phone_number
        ),
        orders (
          id,
          order_id,
          customer_id,
          invoice_no,
          total_amount,
          status,
          created_at,
          notes,
          customers (
            id,
            shop_name,
            owner_name,
            phone,
            address,
            route,
            outstanding_balance
          ),
          profiles!orders_sales_rep_id_fkey (
            full_name
          ),
          order_items (
            id,
            quantity,
            free_quantity,
            products (
              name,
              sku
            )
          )
        )
      `
      )
      .eq("id", id)
      .single();

    if (error) throw error;
    if (!loadingSheet) {
      return NextResponse.json(
        { error: "Loading sheet not found" },
        { status: 404 }
      );
    }

    const driverProfile = Array.isArray(loadingSheet.profiles)
      ? loadingSheet.profiles[0]
      : loadingSheet.profiles;

    const orderIds = loadingSheet.orders?.map((o: any) => o.id) || [];

    // 2. Fetch Invoices & History
    let invoicesMap: Record<
      string,
      { id: string; invoice_no: string; original_amount?: number }
    > = {};

    if (orderIds.length > 0) {
      // A. Get Invoices
      const { data: invoices, error: invoiceError } = await supabaseAdmin
        .from("invoices")
        .select("id, invoice_no, order_id, total_amount")
        .in("order_id", orderIds);

      if (!invoiceError && invoices) {
        const invoiceIds = invoices.map((inv) => inv.id);

        // B. Get History for these invoices to find "Original" amount
        const { data: history } = await supabaseAdmin
          .from("invoice_history")
          .select("invoice_id, previous_data, changed_at")
          .in("invoice_id", invoiceIds)
          .order("changed_at", { ascending: true }); // Oldest first

        invoices.forEach((inv: any) => {
          let originalAmount = inv.total_amount;

          // Base = the amount when this loading sheet was created: the first amount edit
          // made after that holds it. Edits from before loading don't count as a difference.
          if (history) {
            const loadedAt = new Date(loadingSheet.created_at).getTime();
            const invHistory = history.find(
              (h) =>
                h.invoice_id === inv.id &&
                h.previous_data?.total_amount != null &&
                new Date(h.changed_at).getTime() >= loadedAt
            );
            if (invHistory && invHistory.previous_data?.total_amount) {
              originalAmount = invHistory.previous_data.total_amount;
            }
          }

          invoicesMap[inv.order_id] = {
            id: inv.id,
            invoice_no: inv.invoice_no,
            original_amount: originalAmount,
          };
        });
      }
    }

    // B2. Fetch Returns for all customers on this load
    const customerIds = (loadingSheet.orders ?? [])
      .map((o: any) => o.customer_id)
      .filter(Boolean);
    let returnsList: any[] = [];
    if (customerIds.length > 0) {
      const { data: retData } = await supabaseAdmin
        .from("inventory_returns")
        .select(`
          id,
          return_number,
          product_id,
          quantity,
          return_type,
          actual_condition,
          reason,
          customer_id,
          created_at,
          products (
            name,
            sku,
            selling_price
          )
        `)
        .in("customer_id", customerIds);
      returnsList = retData || [];
    }

    // B3. Fetch Unpaid Invoices for all customers on this load
    let customerOutstandingMap: Record<
      string,
      { totalOutstanding: number; unpaidInvoices: any[] }
    > = {};

    if (customerIds.length > 0) {
      const { data: unpaidInvoices } = await supabaseAdmin
        .from("invoices")
        .select(
          `
          id,
          invoice_no,
          manual_invoice_no,
          total_amount,
          paid_amount,
          due_amount,
          status,
          created_at,
          due_date,
          customer_id,
          orders (
            status
          )
        `
        )
        .in("customer_id", customerIds)
        .neq("status", "Paid")
        .order("created_at", { ascending: false });

      (unpaidInvoices || []).forEach((inv: any) => {
        const cId = inv.customer_id;
        if (!cId) return;
        const ordStatus = Array.isArray(inv.orders)
          ? inv.orders[0]?.status
          : inv.orders?.status;
        const isDelivered =
          ordStatus === "Delivered" ||
          inv.status === "Delivered" ||
          (!ordStatus && inv.status !== "Cancelled");
        const isNotCancelled =
          ordStatus !== "Cancelled" && inv.status !== "Cancelled";

        // Include only delivered & non-cancelled invoices
        if (!isDelivered || !isNotCancelled) return;

        if (!customerOutstandingMap[cId]) {
          customerOutstandingMap[cId] = {
            totalOutstanding: 0,
            unpaidInvoices: [],
          };
        }
        const due = Number(
          inv.due_amount != null
            ? inv.due_amount
            : Math.max(0, (inv.total_amount || 0) - (inv.paid_amount || 0))
        );
        if (due <= 0) return;

        customerOutstandingMap[cId].totalOutstanding += due;
        customerOutstandingMap[cId].unpaidInvoices.push({
          id: inv.id,
          invoiceNo: inv.invoice_no || inv.manual_invoice_no || "N/A",
          totalAmount: Number(inv.total_amount || 0),
          paidAmount: Number(inv.paid_amount || 0),
          dueAmount: due,
          status: inv.status || "Unpaid",
          orderStatus: ordStatus || inv.status || "Delivered",
          createdAt: inv.created_at,
          dueDate: inv.due_date,
        });
      });
    }

    // B4. "Pay to lorry" promises: invoices on this load created under a pay-to-lorry unlock,
    // and the overdue bills the customer promised to pay to the driver.
    type PromisedWithState = PromisedLorryInvoice & { currentDue: number; collected: number; isPaid: boolean };
    const payToLorryByInvoice: Record<
      string,
      { requestedByName: string | null; reason: string; createdAt: string; promised: PromisedLorryInvoice[] }
    > = {};
    // One entry per promise, for the "Promised vs Collected" panel on reconciliation
    const payToLorryPromises: Array<{
      unlockId: string;
      customerId: string;
      customerName: string | null;
      requestedByName: string | null;
      createdAt: string;
      invoiceNos: string[];
      promised: PromisedWithState[];
      promisedTotal: number;
      collectedTotal: number;
      /** Set once the load was closed: kept / broken */
      promiseStatus: "kept" | "broken" | null;
      /** Office mark on the reconcile page: did the lorry collect the promised money? */
      lorryMark: "collected" | "not_collected" | null;
      lorryMarkBy: string | null;
    }> = [];
    const promisedBillIds = new Set<string>();
    const loadInvoiceIds = new Set(Object.values(invoicesMap).map((i) => i.id));
    if (loadInvoiceIds.size > 0 && customerIds.length > 0) {
      // One unlock can cover up to 4 invoices, so match on every invoice it was used for
      const { data: lorryUnlocks } = await supabaseAdmin
        .from("customer_unlock_requests")
        .select("id, customer_id, customer_name, status, used_in_invoice_id, requested_by_name, reason, created_at, overdue_details")
        .eq("unlock_type", "pay_on_delivery")
        .neq("status", "rejected")
        .in("customer_id", customerIds);

      const onLoad = (lorryUnlocks || [])
        .map((u: any) => ({ u, onThisLoad: getUsedInvoiceIds(u).filter((invId) => loadInvoiceIds.has(invId)) }))
        .filter((x) => x.onThisLoad.length > 0);

      // Current balance of every promised bill (to show what was collected)
      const billIds = Array.from(new Set(onLoad.flatMap(({ u }) => getPromisedInvoices(u).map((p) => p.id))));
      const billNow = new Map<string, { due: number; paid: boolean }>();
      if (billIds.length > 0) {
        const { data: bills } = await supabaseAdmin
          .from("invoices")
          .select("id, status, due_amount, total_amount, paid_amount")
          .in("id", billIds);
        (bills || []).forEach((b: any) => {
          const due = Number(b.due_amount ?? Math.max(0, Number(b.total_amount || 0) - Number(b.paid_amount || 0)));
          billNow.set(b.id, { due: Math.round(due * 100) / 100, paid: b.status === "Paid" || due <= 0.01 });
        });
      }
      const invNoById = new Map<string, string>(
        Object.values(invoicesMap).map((i) => [i.id, i.invoice_no] as [string, string])
      );

      onLoad.forEach(({ u, onThisLoad }) => {
        const promised = getPromisedInvoices(u);
        promised.forEach((p) => promisedBillIds.add(p.id));
        onThisLoad.forEach((invId) => {
          payToLorryByInvoice[invId] = {
            requestedByName: u.requested_by_name || null,
            reason: u.reason || "",
            createdAt: u.created_at,
            promised,
          };
        });

        const withState: PromisedWithState[] = promised.map((p) => {
          const now = billNow.get(p.id);
          const currentDue = now ? (now.paid ? 0 : now.due) : 0;
          return {
            ...p,
            currentDue,
            collected: Math.max(0, Math.round((p.dueAmount - currentDue) * 100) / 100),
            isPaid: now ? now.paid : true,
          };
        });
        const status = (u.overdue_details as any)?.promise_status;
        payToLorryPromises.push({
          unlockId: u.id,
          customerId: u.customer_id,
          customerName: u.customer_name || null,
          requestedByName: u.requested_by_name || null,
          createdAt: u.created_at,
          invoiceNos: onThisLoad.map((id) => invNoById.get(id) || "").filter(Boolean),
          promised: withState,
          promisedTotal: Math.round(withState.reduce((s, p) => s + p.dueAmount, 0) * 100) / 100,
          collectedTotal: Math.round(withState.reduce((s, p) => s + p.collected, 0) * 100) / 100,
          promiseStatus: status === "kept" || status === "broken" ? status : null,
          lorryMark: getPayToLorryMark(u),
          lorryMarkBy: (u.overdue_details as any)?.lorry_collection_by || null,
        });
      });
    }
    Object.values(customerOutstandingMap).forEach((c) =>
      c.unpaidInvoices.forEach((inv) => {
        inv.promisedToLorry = promisedBillIds.has(inv.id);
      })
    );

    // 3. Format Response
    const formattedResponse = {
      payToLorryPromises,
      id: loadingSheet.id,
      loadId: loadingSheet.load_id,
      lorryNumber: loadingSheet.lorry_number,
      driverId: loadingSheet.driver_id,
      driverName: driverProfile?.full_name || "Unknown",
      driverEmail: driverProfile?.email || "",
      driverPhone: driverProfile?.phone_number || "",
      helperName: loadingSheet.helper_name || "",
      loadingDate: loadingSheet.loading_date,
      status: loadingSheet.status,
      createdAt: loadingSheet.created_at,

      totalOrders: loadingSheet.orders?.length || 0,
      totalAmount:
        loadingSheet.orders?.reduce(
          (sum: number, order: any) => sum + (order.total_amount || 0),
          0
        ) || 0,
      totalItems:
        loadingSheet.orders?.reduce(
          (sum: number, order: any) =>
            sum +
            (order.order_items?.reduce(
              (itemSum: number, item: any) =>
                itemSum + item.quantity + item.free_quantity,
              0
            ) || 0),
          0
        ) || 0,

      orders:
        loadingSheet.orders?.map((order: any) => {
          const salesRepProfile = Array.isArray(order.profiles)
            ? order.profiles[0]
            : order.profiles;

          const invoiceDetails = invoicesMap[order.id];
          const currentTotal = order.total_amount || 0;
          const originalTotal = invoiceDetails?.original_amount ?? currentTotal;
          const custId = order.customer_id || order.customers?.id || "";
          const custOutstanding = customerOutstandingMap[custId] || {
            totalOutstanding: 0,
            unpaidInvoices: [],
          };

          return {
            id: order.id,
            orderId: order.order_id,
            invoiceId: invoiceDetails?.id || null,
            invoiceNo: invoiceDetails?.invoice_no || order.invoice_no || "N/A",
            // Set when the invoice was created under a "pay to lorry" unlock
            payToLorry: invoiceDetails?.id ? payToLorryByInvoice[invoiceDetails.id] || null : null,
            // Set when this order is a return-note pickup (printed as a return note)
            returnNoteNumber:
              (order.notes || "").match(/\[(?:RETURN_NOTE|DAMAGE_EXCHANGE|DAMAGE_RETURN):\s*([^\]]+)\]/)?.[1]?.trim() || null,

            // Amount Logic
            totalAmount: currentTotal, // Final/Current Amount
            originalAmount: originalTotal, // Amount at Dispatch
            isModified: currentTotal !== originalTotal,

            status: order.status,
            createdAt: order.created_at,
            customer: {
              id: custId,
              shopName: order.customers?.shop_name || "Unknown",
              ownerName: order.customers?.owner_name || "",
              phone: order.customers?.phone || "",
              address: order.customers?.address || "",
              route: order.customers?.route || "",
              outstandingBalance: Number(order.customers?.outstanding_balance || 0),
              unpaidInvoices: custOutstanding.unpaidInvoices,
              calculatedOutstanding: custOutstanding.totalOutstanding,
            },
            salesRep: {
              name: salesRepProfile?.full_name || "Not Assigned",
            },
            items:
              order.order_items?.map((item: any) => ({
                id: item.id,
                quantity: item.quantity,
                freeQuantity: item.free_quantity,
                productName: item.products?.name || "Unknown Product",
                sku: item.products?.sku || "",
              })) || [],
            returns: returnsList
              .filter((r: any) => {
                const invNo = invoiceDetails?.invoice_no || order.invoice_no;
                return invNo && invNo !== "N/A" && r.reason && r.reason.toLowerCase().includes(invNo.toLowerCase());
              })
              .map((r: any) => ({
                id: r.id,
                returnNumber: r.return_number,
                productId: r.product_id,
                productName: r.products?.name || "Unknown Product",
                sku: r.products?.sku || "",
                quantity: r.quantity,
                returnType: r.return_type || "Exchange",
                actualCondition: r.actual_condition || null,
                price: r.products?.selling_price || 0,
                totalValue: r.quantity * (r.products?.selling_price || 0),
                createdAt: r.created_at,
              })),
          };
        }) || [],
    };

    return NextResponse.json(formattedResponse);
  } catch (error: any) {
    console.error("Error fetching loading sheet details:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const body = await request.json();
    const validatedData = updateLoadingSheetSchema.parse(body);
    const updateData: any = {};
    if (validatedData.lorryNumber)
      updateData.lorry_number = validatedData.lorryNumber;
    if (validatedData.driverId) updateData.driver_id = validatedData.driverId;
    if (validatedData.helperName !== undefined)
      updateData.helper_name = validatedData.helperName;
    if (validatedData.loadingDate)
      updateData.loading_date = validatedData.loadingDate;
    if (validatedData.status) updateData.status = validatedData.status;

    const { data, error } = await supabaseAdmin
      .from("loading_sheets")
      .update(updateData)
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json({
      message: "Loading sheet updated successfully",
      data,
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
