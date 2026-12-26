import { NextRequest } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { chinaSupplierId, ImportError, importsRoute, loadShipment, must } from "@/lib/import-server";
import { clearProfitCache } from "@/lib/import-profit";

type Ctx = { params: Promise<{ id: string }> };
const schema = z.object({ purchaseId: z.uuid() });

// Connects a China bill that was already entered in Distribution. Stock is not changed.
export async function POST(request: NextRequest, { params }: Ctx) {
  return importsRoute(async () => {
    const { id } = await params;
    const { purchaseId } = schema.parse(await request.json());
    const s = await loadShipment(id);
    if (s.status !== "Received" && (s.items.length || ["Receiving", "Cancelled"].includes(s.status))) {
      throw new ImportError("Old bills can only be added to an empty shipment or a received one");
    }
    const [bill, used, china] = await Promise.all([
      supabaseAdmin.from("purchases")
        .select("id, supplier_id, purchase_date, items:purchase_items (product_id, quantity, free_quantity, unit_cost, actual_unit_cost, selling_price, product:products (name))")
        .eq("id", purchaseId).maybeSingle().then(must),
      supabaseAdmin.from("import_shipment_items").select("id").eq("purchase_id", purchaseId).limit(1).then(must),
      chinaSupplierId(),
    ]);
    if (!bill || bill.supplier_id !== china) throw new ImportError("China bill not found", 404);
    if (used?.length) throw new ImportError("This bill is already in a shipment", 409);
    const items = (bill.items as any[]).filter((i) => Number(i.quantity) + Number(i.free_quantity) > 0);
    if (!items.length) throw new ImportError("This bill has no items");
    must(await supabaseAdmin.from("import_shipment_items").insert(items.map((i, n) => {
      const units = Number(i.quantity) + Number(i.free_quantity);
      return {
        shipment_id: id, product_id: i.product_id, item_name: i.product?.name ?? "Item", quantity: units, received_quantity: units,
        currency: "LKR", unit_price: Number(i.actual_unit_cost ?? i.unit_cost) || 0, selling_price: i.selling_price || null,
        purchase_id: purchaseId, sort_order: s.items.length + n,
      };
    })));
    if (s.status !== "Received") {
      const now = new Date().toISOString();
      must(await supabaseAdmin.from("import_shipments")
        .update({ status: "Received", arrival_date: bill.purchase_date, received_at: now, updated_at: now }).eq("id", id));
    }
    clearProfitCache();
  });
}

// Takes a connected old bill out of the shipment again. The bill itself stays in Distribution.
export async function DELETE(request: NextRequest, { params }: Ctx) {
  return importsRoute(async () => {
    const { id } = await params;
    const { purchaseId } = schema.parse(await request.json());
    const s = await loadShipment(id);
    if (purchaseId === s.receivedPurchaseId) throw new ImportError("This bill was made by receiving the shipment, so it stays connected");
    must(await supabaseAdmin.from("import_shipment_items").delete().eq("shipment_id", id).eq("purchase_id", purchaseId));
    if (s.items.every((i) => i.purchaseId === purchaseId)) {
      must(await supabaseAdmin.from("import_shipments").update({ status: "Arrived", arrival_date: null, received_at: null }).eq("id", id));
    }
    clearProfitCache();
  });
}
