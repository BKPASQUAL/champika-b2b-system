// Server-only: protection against the same bill being created twice.
//
// 1. Same save sent twice (weak connection, double tap, automatic retry):
//    the browser sends the same clientRequestId, stored on orders.client_request_id
//    (unique). The second request gets the bill that already exists.
// 2. Same bill entered again by hand (new page, other user): same customer, same items
//    and quantities, same amount within the last few minutes → the page asks the user
//    to confirm before a second bill is made.
import { supabaseAdmin } from "@/lib/supabase-admin";
import { rebuildFifoCostsSafe } from "@/lib/fifo-rebuild";

/** How far back the "possible duplicate" check looks. */
export const DUPLICATE_WINDOW_MINUTES = 15;

/** An order with no invoice older than this is a save that stopped half way (not still running). */
export const HALF_SAVED_AFTER_MS = 3 * 60 * 1000;

/**
 * Undo a bill save that stopped before its invoice was made: delete the rep commission,
 * order items and order, then rebuild FIFO for those products so the stock cost layers get
 * back the quantity the half save took. An order that has an invoice is never touched.
 */
export async function undoHalfSavedOrder(orderDbId: string): Promise<{ undone: boolean; reason?: string }> {
  const { data: inv, error: invErr } = await supabaseAdmin
    .from("invoices")
    .select("id")
    .eq("order_id", orderDbId)
    .limit(1)
    .maybeSingle();
  if (invErr) throw invErr;
  if (inv) return { undone: false, reason: "This order has an invoice — it is a real bill." };

  const { data: items, error: itemsReadErr } = await supabaseAdmin
    .from("order_items")
    .select("product_id")
    .eq("order_id", orderDbId);
  if (itemsReadErr) throw itemsReadErr;
  const productIds = [...new Set((items || []).map((i: any) => i.product_id).filter(Boolean))] as string[];

  const { error: commErr } = await supabaseAdmin.from("rep_commissions").delete().eq("order_id", orderDbId);
  if (commErr) throw commErr;
  const { error: itemsErr } = await supabaseAdmin.from("order_items").delete().eq("order_id", orderDbId);
  if (itemsErr) throw itemsErr;
  const { error: orderErr } = await supabaseAdmin.from("orders").delete().eq("id", orderDbId);
  if (orderErr) throw orderErr;

  // FIFO rebuild skips orders without an invoice and recounts remaining stock per layer
  if (productIds.length > 0) await rebuildFifoCostsSafe(productIds);
  return { undone: true };
}

/** True when the database has no orders.client_request_id column yet (SQL not run). */
export function isMissingColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === "42703" ||
    err.code === "PGRST204" ||
    (/client_request_id/.test(err.message || "") && /column|schema cache/i.test(err.message || ""))
  );
}

export type ExistingRequestResult =
  | { state: "done"; order: { id: string; order_id: string }; invoice: Record<string, any> }
  | { state: "in_progress" }
  | { state: "failed"; orderId: string; orderDbId: string };

/**
 * Bill already made for this clientRequestId? Waits a few seconds when the first request
 * is still being saved (order exists, invoice not yet).
 */
export async function findExistingByClientRequestId(clientRequestId: string): Promise<ExistingRequestResult | null> {
  const { data: order, error } = await supabaseAdmin
    .from("orders")
    .select("id, order_id, created_at")
    .eq("client_request_id", clientRequestId)
    .maybeSingle();
  if (error || !order) return null; // includes "column not there yet"

  for (let i = 0; i < 10; i++) {
    const { data: invoice } = await supabaseAdmin.from("invoices").select("*").eq("order_id", order.id).maybeSingle();
    if (invoice) return { state: "done", order, invoice };
    await new Promise((r) => setTimeout(r, 1000));
  }

  // Order without invoice for a long time: the first save stopped half way
  const ageMs = Date.now() - new Date(order.created_at).getTime();
  return ageMs > HALF_SAVED_AFTER_MS
    ? { state: "failed", orderId: order.order_id, orderDbId: order.id }
    : { state: "in_progress" };
}

export interface PossibleDuplicate {
  invoiceId: string;
  invoiceNo: string;
  orderId: string;
  createdAt: string;
  createdByName: string | null;
  totalAmount: number;
}

/**
 * A bill for the same customer with the same items, quantities and amount made in the last
 * DUPLICATE_WINDOW_MINUTES (cancelled orders ignored).
 */
export async function findPossibleDuplicate(params: {
  customerId: string;
  grandTotal: number;
  items: Array<{ productId: string; quantity: number; freeQuantity?: number | null }>;
}): Promise<PossibleDuplicate | null> {
  const since = new Date(Date.now() - DUPLICATE_WINDOW_MINUTES * 60 * 1000).toISOString();
  const { data: recent } = await supabaseAdmin
    .from("orders")
    .select("id, order_id, total_amount, status, created_at, created_by")
    .eq("customer_id", params.customerId)
    .gte("created_at", since)
    .neq("status", "Cancelled")
    .order("created_at", { ascending: false })
    .limit(20);

  const sameAmount = (recent || []).filter(
    (o: any) => Math.abs(Number(o.total_amount || 0) - Number(params.grandTotal || 0)) < 0.01
  );
  if (sameAmount.length === 0) return null;

  const signature = (rows: Array<{ productId: string; qty: number }>) => {
    const m = new Map<string, number>();
    rows.forEach((r) => m.set(r.productId, Math.round(((m.get(r.productId) || 0) + r.qty) * 1000) / 1000));
    return Array.from(m.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([p, q]) => `${p}:${q}`)
      .join("|");
  };
  const wanted = signature(
    params.items.map((i) => ({ productId: i.productId, qty: Number(i.quantity || 0) + Number(i.freeQuantity || 0) }))
  );

  const { data: orderItems } = await supabaseAdmin
    .from("order_items")
    .select("order_id, product_id, quantity, free_quantity")
    .in(
      "order_id",
      sameAmount.map((o: any) => o.id)
    );

  for (const o of sameAmount) {
    const rows = (orderItems || [])
      .filter((it: any) => it.order_id === o.id)
      .map((it: any) => ({
        productId: it.product_id,
        qty: Number(it.quantity || 0) + Number(it.free_quantity || 0),
      }));
    if (signature(rows) !== wanted) continue;

    const { data: inv } = await supabaseAdmin
      .from("invoices")
      .select("id, invoice_no, manual_invoice_no")
      .eq("order_id", o.id)
      .maybeSingle();
    if (!inv) continue;

    let createdByName: string | null = null;
    if (o.created_by) {
      const { data: prof } = await supabaseAdmin.from("profiles").select("full_name").eq("id", o.created_by).maybeSingle();
      createdByName = prof?.full_name || null;
    }
    return {
      invoiceId: inv.id,
      invoiceNo: inv.manual_invoice_no || inv.invoice_no,
      orderId: o.order_id,
      createdAt: o.created_at,
      createdByName,
      totalAmount: Number(o.total_amount || 0),
    };
  }
  return null;
}
