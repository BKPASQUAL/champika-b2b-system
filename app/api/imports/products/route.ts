import { supabaseAdmin } from "@/lib/supabase-admin";
import { fetchAll, importsRoute } from "@/lib/import-server";

export const dynamic = "force-dynamic";

// Distribution products sold under "China", for choosing shipment items
export async function GET() {
  return importsRoute(async () => {
    const rows = await fetchAll((a, b) => supabaseAdmin.from("products")
      .select("id, name, sku, selling_price, cost_price, actual_cost_price, stock_quantity")
      .ilike("supplier_name", "china%").eq("is_active", true).order("name").order("id").range(a, b));
    return rows.map((p: any) => ({
      id: p.id, name: p.name, sku: p.sku ?? "", sellingPrice: Number(p.selling_price) || 0,
      cost: Number(p.actual_cost_price) || Number(p.cost_price) || 0, stock: Number(p.stock_quantity) || 0,
    }));
  });
}
