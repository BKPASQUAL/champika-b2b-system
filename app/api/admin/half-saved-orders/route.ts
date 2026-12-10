import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { HALF_SAVED_AFTER_MS, undoHalfSavedOrder } from "@/lib/invoice-duplicates";

export const dynamic = "force-dynamic";

const LOOK_BACK_DAYS = 180;

/**
 * GET /api/admin/half-saved-orders
 * Bill saves that stopped half way: an "ORD-…" order with no invoice, older than a few
 * minutes (newer ones may still be saving). Stock conversions ("SC-…") never have an
 * invoice and are not listed.
 */
export async function GET() {
  try {
    const since = new Date(Date.now() - LOOK_BACK_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const before = new Date(Date.now() - HALF_SAVED_AFTER_MS).toISOString();

    const rows: any[] = [];
    for (let start = 0; ; start += 1000) {
      const { data, error } = await supabaseAdmin
        .from("orders")
        .select(
          "id, order_id, order_date, created_at, total_amount, status, customers (shop_name), profiles!orders_sales_rep_id_fkey (full_name), invoices (id), order_items (id)"
        )
        .like("order_id", "ORD-%")
        .gte("created_at", since)
        .lte("created_at", before)
        .order("created_at", { ascending: false })
        .range(start, start + 999);
      if (error) throw error;
      rows.push(...(data || []).filter((o: any) => !o.invoices || o.invoices.length === 0));
      if (!data || data.length < 1000) break;
    }

    return NextResponse.json({
      orders: rows.map((o: any) => ({
        id: o.id,
        orderNo: o.order_id,
        orderDate: o.order_date,
        createdAt: o.created_at,
        totalAmount: Number(o.total_amount || 0),
        status: o.status,
        customerName: o.customers?.shop_name || "—",
        repName: o.profiles?.full_name || null,
        itemCount: (o.order_items || []).length,
      })),
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Could not load half-saved orders" }, { status: 500 });
  }
}

/**
 * POST /api/admin/half-saved-orders  { orderIds: string[] }
 * Removes the half-saved orders (items, rep commission, order) and puts their FIFO stock
 * back. Orders that have an invoice are skipped.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const orderIds: string[] = Array.isArray(body.orderIds) ? body.orderIds.filter((x: any) => typeof x === "string") : [];
    if (orderIds.length === 0) return NextResponse.json({ error: "No orders selected" }, { status: 400 });

    const results: Array<{ id: string; undone: boolean; reason?: string }> = [];
    for (const id of orderIds) {
      try {
        const r = await undoHalfSavedOrder(id);
        results.push({ id, ...r });
      } catch (e: any) {
        results.push({ id, undone: false, reason: e?.message || "Error" });
      }
    }
    return NextResponse.json({ results, removed: results.filter((r) => r.undone).length });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Could not remove orders" }, { status: 500 });
  }
}
