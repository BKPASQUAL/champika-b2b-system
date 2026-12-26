import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { fetchAll, importsRoute, must, supplierRow, supplierSchema } from "@/lib/import-server";

export const dynamic = "force-dynamic";

// China suppliers, each with what was ordered, paid and still owed per currency
export async function GET() {
  return importsRoute(async () => {
    const [suppliers, items, payments] = await Promise.all([
      supabaseAdmin.from("import_suppliers").select("*").order("name").then(must),
      fetchAll((a, b) => supabaseAdmin.from("import_shipment_items")
        .select("id, supplier_id, shipment_id, quantity, unit_price, currency, purchase_id, shipment:import_shipments (status, received_purchase_id)")
        .not("supplier_id", "is", null).order("id").range(a, b)),
      fetchAll((a, b) => supabaseAdmin.from("import_supplier_payments")
        .select("id, supplier_id, currency, amount, rate").order("id").range(a, b)),
    ]);
    return suppliers!.map((s: any) => {
      const mine = items.filter((i: any) => i.supplier_id === s.id && i.shipment?.status !== "Cancelled");
      const paid = payments.filter((p: any) => p.supplier_id === s.id);
      const balances = ["CNY", "USD", "LKR"].map((currency) => {
        // Planned goods are not owed yet. Lines copied from an old Distribution bill hold the
        // full landed cost, not the supplier's price, so they are not a supplier debt.
        const ordered = mine
          .filter((i: any) => i.currency === currency && i.shipment?.status !== "Planned" &&
            !(i.purchase_id && i.purchase_id !== i.shipment?.received_purchase_id))
          .reduce((t: number, i: any) => t + Number(i.quantity) * Number(i.unit_price), 0);
        const sent = paid.filter((p: any) => p.currency === currency).reduce((t: number, p: any) => t + Number(p.amount), 0);
        return { currency, ordered, paid: sent, balance: ordered - sent };
      }).filter((b) => b.ordered || b.paid);
      return {
        id: s.id, name: s.name, contactPerson: s.contact_person ?? "", phone: s.phone ?? "", wechat: s.wechat ?? "",
        email: s.email ?? "", city: s.city ?? "", productsNote: s.products_note ?? "", notes: s.notes ?? "",
        currency: s.currency, isActive: s.is_active,
        shipments: new Set(mine.map((i: any) => i.shipment_id)).size, items: mine.length,
        paidLkr: paid.reduce((t: number, p: any) => t + Number(p.amount) * Number(p.rate), 0),
        balances,
      };
    });
  });
}

export async function POST(request: NextRequest) {
  return importsRoute(async () => {
    const v = supplierSchema.parse(await request.json());
    return must(await supabaseAdmin.from("import_suppliers").insert(supplierRow(v)).select("id, name").single());
  });
}
