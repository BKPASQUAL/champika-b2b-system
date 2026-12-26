import { NextRequest } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { currencySchema, ImportError, importsRoute, inBatches, loadShipment, must } from "@/lib/import-server";
import { clearProfitCache } from "@/lib/import-profit";

const schema = z.array(z.object({
  id: z.uuid().nullish(),
  supplierId: z.uuid().nullish(),
  productId: z.uuid().nullish(),
  itemName: z.string().trim().min(1, "Enter the item name"),
  quantity: z.number("Enter the quantity").int("Quantity must be a whole number").min(1, "Enter the quantity"),
  currency: currencySchema,
  unitPrice: z.number().min(0),
  cbm: z.number().min(0),
  sellingPrice: z.number().min(0).nullish(),
})).max(1000);

// Saves the whole item list of a shipment. After receiving, quantities and products are in
// Distribution stock, so only the supplier, price and volume can still change.
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return importsRoute(async () => {
    const { id } = await params;
    const items = schema.parse(await request.json());
    const s = await loadShipment(id);
    if (s.status === "Receiving") throw new ImportError("This shipment is being received now", 409);
    const known = new Set(s.items.map((i) => i.id));
    if (items.some((i) => i.id && !known.has(i.id))) throw new ImportError("The item list was changed. Please refresh.", 409);

    type Item = (typeof items)[number];
    const costFields = (i: Item) => ({
      supplier_id: i.supplierId || null, currency: i.currency, unit_price: i.unitPrice, cbm: i.cbm,
    });
    if (s.status === "Received") {
      await inBatches(items.filter((i) => i.id), 10, async (i) => {
        must(await supabaseAdmin.from("import_shipment_items").update(costFields(i)).eq("id", i.id!));
      });
    } else {
      const rows = items.map((i, n) => ({
        id: i.id,
        row: {
          ...costFields(i), shipment_id: id, product_id: i.productId || null, item_name: i.itemName,
          quantity: i.quantity, selling_price: i.sellingPrice || null, sort_order: n,
        },
      }));
      const added = rows.filter((r) => !r.id).map((r) => r.row);
      const kept = rows.filter((r) => r.id).map((r) => ({ id: r.id!, ...r.row }));
      if (kept.length) must(await supabaseAdmin.from("import_shipment_items").upsert(kept));
      if (added.length) must(await supabaseAdmin.from("import_shipment_items").insert(added));
      const keep = new Set(kept.map((k) => k.id));
      const removed = [...known].filter((k) => !keep.has(k));
      for (let i = 0; i < removed.length; i += 100) {
        must(await supabaseAdmin.from("import_shipment_items").delete().in("id", removed.slice(i, i + 100)));
      }
    }
    clearProfitCache();
  });
}
