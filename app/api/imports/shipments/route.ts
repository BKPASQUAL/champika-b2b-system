import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { importsRoute, loadShipments, must, shipmentRow, shipmentSchema } from "@/lib/import-server";
import { clearProfitCache } from "@/lib/import-profit";

export const dynamic = "force-dynamic";

export async function GET() {
  return importsRoute(async () =>
    (await loadShipments()).map(({ items, costs: _costs, landed, ...s }) => ({
      ...s,
      itemCount: items.length,
      units: items.reduce((n, i) => n + i.units, 0),
      suppliers: [...new Set(items.map((i) => i.supplierName).filter(Boolean))],
      totalCbm: landed.totalCbm,
      goodsTotal: landed.goodsTotal,
      otherTotal: landed.otherTotal,
      landedTotal: landed.landedTotal,
      missingRates: landed.missingRates,
    })),
  );
}

export async function POST(request: NextRequest) {
  return importsRoute(async (userId) => {
    const v = shipmentSchema.parse(await request.json());
    const row = must(await supabaseAdmin.from("import_shipments")
      .insert({ ...shipmentRow(v), status: v.status ?? "Planned", created_by: userId }).select("id").single());
    clearProfitCache();
    return row;
  });
}
