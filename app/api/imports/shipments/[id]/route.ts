import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { costPerBillProduct, fetchAll, ImportError, importsRoute, loadShipment, must, shipmentRow, shipmentSchema } from "@/lib/import-server";
import { clearProfitCache } from "@/lib/import-profit";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: NextRequest, { params }: Ctx) {
  return importsRoute(async () => {
    const s = await loadShipment((await params).id);
    const billIds = [...new Set(s.items.map((i) => i.purchaseId).filter((x): x is string => !!x))];
    const [bills, lines] = billIds.length
      ? await Promise.all([
          supabaseAdmin.from("purchases").select("id, purchase_id, invoice_no, purchase_date").in("id", billIds).then(must),
          fetchAll((a, b) => supabaseAdmin.from("purchase_items").select("id, purchase_id, product_id, actual_unit_cost")
            .in("purchase_id", billIds).order("id").range(a, b)),
        ])
      : [[], []];
    // Items whose cost in stock no longer matches this page (a cost was added after receiving)
    const outdatedCosts = costPerBillProduct(s.items).filter((g) =>
      lines.some((l: any) => l.purchase_id === g.purchaseId && l.product_id === g.productId &&
        Math.abs(Number(l.actual_unit_cost) - g.unit) > 0.0001)).length;
    return {
      ...s,
      outdatedCosts,
      bills: (bills ?? []).map((b: any) => ({
        id: b.id, billNo: b.purchase_id, invoiceNo: b.invoice_no, date: b.purchase_date, linked: b.id !== s.receivedPurchaseId,
      })),
    };
  });
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  return importsRoute(async () => {
    const { id } = await params;
    const v = shipmentSchema.parse(await request.json());
    const s = await loadShipment(id);
    if (s.status === "Receiving") throw new ImportError("This shipment is being received now", 409);
    const done = s.status === "Received";
    if (done && s.receivedPurchaseId && v.shipmentNo !== s.shipmentNo) {
      throw new ImportError("The shipment number is on the Distribution bill, so it cannot be changed now");
    }
    // Only saves if the status is still what we read, so it can never undo a receive
    const row = { ...shipmentRow(v), ...(!done && v.status && { status: v.status }) };
    const updated = must(await supabaseAdmin.from("import_shipments").update(row).eq("id", id).eq("status", s.status).select("id"));
    if (!updated?.length) throw new ImportError("This shipment was just changed. Please refresh.", 409);
    clearProfitCache();
  });
}

export async function DELETE(_: NextRequest, { params }: Ctx) {
  return importsRoute(async () => {
    const gone = must(await supabaseAdmin.from("import_shipments").delete().eq("id", (await params).id)
      .not("status", "in", "(Receiving,Received)").select("id"));
    if (!gone?.length) throw new ImportError("A received shipment cannot be deleted, because its stock is in Distribution", 409);
    clearProfitCache();
  });
}
