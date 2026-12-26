import { NextRequest } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { currencySchema, fetchAll, importsRoute, must, textSchema } from "@/lib/import-server";

export const dynamic = "force-dynamic";

const schema = z.object({
  supplierId: z.uuid("Choose a supplier"),
  shipmentId: z.uuid().nullish(),
  paymentDate: z.iso.date("Enter the date"),
  currency: currencySchema,
  amount: z.number().positive("Enter the amount"),
  rate: z.number().positive("Enter the exchange rate"),
  reference: textSchema,
  notes: textSchema,
});

// Money sent to China suppliers
export async function GET() {
  return importsRoute(async () => {
    const rows = await fetchAll((a, b) => supabaseAdmin.from("import_supplier_payments")
      .select("*, supplier:import_suppliers (name), shipment:import_shipments (shipment_no)")
      .order("payment_date", { ascending: false }).order("id").range(a, b));
    return rows.map((p: any) => ({
      id: p.id, supplierId: p.supplier_id, supplierName: p.supplier?.name ?? "", shipmentId: p.shipment_id,
      shipmentNo: p.shipment?.shipment_no ?? "", paymentDate: p.payment_date, currency: p.currency,
      amount: Number(p.amount), rate: Number(p.rate), reference: p.reference ?? "", notes: p.notes ?? "",
    }));
  });
}

export async function POST(request: NextRequest) {
  return importsRoute(async (userId) => {
    const v = schema.parse(await request.json());
    must(await supabaseAdmin.from("import_supplier_payments").insert({
      supplier_id: v.supplierId, shipment_id: v.shipmentId || null, payment_date: v.paymentDate, currency: v.currency,
      amount: v.amount, rate: v.currency === "LKR" ? 1 : v.rate, reference: v.reference, notes: v.notes, created_by: userId,
    }));
  });
}
