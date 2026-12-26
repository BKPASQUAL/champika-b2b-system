import { NextRequest } from "next/server";
import { importsRoute, loadShipment } from "@/lib/import-server";
import { cachedShipmentProfit, shipmentProfit } from "@/lib/import-profit";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// ?shipment=<id> → one shipment; otherwise every shipment and supplier
export async function GET(request: NextRequest) {
  return importsRoute(async () => {
    const id = request.nextUrl.searchParams.get("shipment");
    return id ? shipmentProfit([await loadShipment(id)]) : cachedShipmentProfit();
  });
}
