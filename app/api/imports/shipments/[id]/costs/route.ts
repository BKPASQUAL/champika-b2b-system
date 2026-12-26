import { NextRequest } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { currencySchema, ImportError, importsRoute, loadShipment, must, textSchema } from "@/lib/import-server";
import { clearProfitCache } from "@/lib/import-profit";

const schema = z.array(z.object({
  costType: z.string().trim().min(1, "Choose the cost type"),
  description: textSchema,
  currency: currencySchema,
  amount: z.number().min(0),
  splitBy: z.enum(["value", "cbm", "qty"]),
})).max(200);

// Saves the whole cost list of a shipment
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return importsRoute(async () => {
    const { id } = await params;
    const costs = schema.parse(await request.json());
    const s = await loadShipment(id);
    if (s.status === "Receiving") throw new ImportError("This shipment is being received now", 409);
    // New rows first, so a failed save never loses the old ones
    if (costs.length) {
      must(await supabaseAdmin.from("import_shipment_costs").insert(costs.map((c, n) => ({
        shipment_id: id, cost_type: c.costType, description: c.description, currency: c.currency,
        amount: c.amount, split_by: c.splitBy, sort_order: n,
      }))));
    }
    if (s.costs.length) must(await supabaseAdmin.from("import_shipment_costs").delete().in("id", s.costs.map((c) => c.id)));
    clearProfitCache();
  });
}
