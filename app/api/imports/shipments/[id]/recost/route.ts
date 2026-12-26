import { NextRequest } from "next/server";
import { importsRoute, recostShipment } from "@/lib/import-server";
import { clearProfitCache } from "@/lib/import-profit";

export const maxDuration = 300;

// Pushes changed costs of a received shipment to Distribution stock and past invoices
export async function POST(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return importsRoute(async () => {
    const result = await recostShipment((await params).id);
    clearProfitCache();
    return result;
  });
}
