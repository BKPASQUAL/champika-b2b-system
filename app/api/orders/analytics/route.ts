// app/api/orders/analytics/route.ts
// Line-level sales / cost / profit for a set of orders (Pending page "Analytics").
// Cost per unit = the line's FIFO actual_unit_cost, else the product's cost_price,
// and is charged on qty + free (same as the order details page).
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

const CHUNK = 100;

/**
 * Only an active admin may see cost and profit.
 * Prefers the Supabase session cookie; the app keeps its login in localStorage and the
 * cookie can be gone (expired, or signed out on another device), so it falls back to the
 * user id the page sends — the same check /api/invoices/[id]/cancel uses.
 */
async function isAdminCaller(fallbackUserId?: unknown): Promise<boolean> {
  let userId: string | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userId = user?.id ?? null;
  } catch {
    userId = null;
  }
  if (!userId && typeof fallbackUserId === "string" && fallbackUserId) userId = fallbackUserId;
  if (!userId) return false;

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("role, is_active")
    .eq("id", userId)
    .single();
  return !!profile && profile.is_active !== false && (profile.role === "admin" || profile.role === "super_admin");
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    if (!(await isAdminCaller(body?.userId))) {
      return NextResponse.json({ error: "Only admins can view analytics" }, { status: 403 });
    }

    const orderIds: string[] = Array.isArray(body?.orderIds)
      ? body.orderIds.filter((x: unknown) => typeof x === "string" && x)
      : [];
    if (orderIds.length === 0) {
      return NextResponse.json({ error: "orderIds is required" }, { status: 400 });
    }

    const orders: any[] = [];
    for (let i = 0; i < orderIds.length; i += CHUNK) {
      const { data, error } = await supabaseAdmin
        .from("orders")
        .select(
          `
          id,
          order_id,
          invoice_no,
          customers ( shop_name ),
          invoices ( invoice_no ),
          order_items (
            quantity,
            free_quantity,
            unit_price,
            total_price,
            actual_unit_cost,
            products (
              id, sku, name, supplier_name, category, sub_category,
              product_family, brand, cost_price
            )
          )
        `
        )
        .in("id", orderIds.slice(i, i + CHUNK));
      if (error) throw error;
      orders.push(...(data ?? []));
    }

    const lines = orders.flatMap((o: any) => {
      const invoiceNo = o.invoices?.[0]?.invoice_no || o.invoice_no || o.order_id;
      const shop = o.customers?.shop_name || "Unknown";
      return (o.order_items ?? []).map((it: any) => {
        const p = it.products ?? {};
        const qty = Number(it.quantity) || 0;
        const free = Number(it.free_quantity) || 0;
        const actual = Number(it.actual_unit_cost) || 0;
        const unitCost = actual > 0 ? actual : Number(p.cost_price) || 0;
        const sales = Number(it.total_price) || 0;
        const cost = unitCost * (qty + free);
        return {
          orderId: o.id,
          invoiceNo,
          shop,
          productId: p.id || "",
          sku: p.sku || "-",
          product: p.name || "Unknown product",
          supplier: p.supplier_name || "",
          category: p.category || "",
          subCategory: p.sub_category || "",
          family: p.product_family || "",
          brand: p.brand || "",
          qty,
          free,
          sales,
          cost,
          hasCost: unitCost > 0,
        };
      });
    });

    return NextResponse.json({ orders: orders.length, lines });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
