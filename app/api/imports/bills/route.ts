import { supabaseAdmin } from "@/lib/supabase-admin";
import { chinaSupplierId, fetchAll, importsRoute } from "@/lib/import-server";

export const dynamic = "force-dynamic";

// China bills in Distribution that are not in any shipment yet
export async function GET() {
  return importsRoute(async () => {
    const china = await chinaSupplierId();
    const [bills, used] = await Promise.all([
      fetchAll((a, b) => supabaseAdmin.from("purchases")
        .select("id, purchase_id, invoice_no, purchase_date, total_amount, items:purchase_items (count)")
        .eq("supplier_id", china).order("purchase_date", { ascending: false }).order("id").range(a, b)),
      fetchAll((a, b) => supabaseAdmin.from("import_shipment_items").select("id, purchase_id")
        .not("purchase_id", "is", null).order("id").range(a, b)),
    ]);
    const taken = new Set(used.map((u: any) => u.purchase_id));
    return bills.filter((b: any) => !taken.has(b.id)).map((b: any) => ({
      id: b.id, billNo: b.purchase_id, invoiceNo: b.invoice_no, date: b.purchase_date,
      total: Number(b.total_amount), items: b.items?.[0]?.count ?? 0,
    }));
  });
}
