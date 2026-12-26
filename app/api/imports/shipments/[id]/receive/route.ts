import { NextRequest } from "next/server";
import { z } from "zod";
import { importsRoute, receiveShipment } from "@/lib/import-server";
import { clearProfitCache } from "@/lib/import-profit";

export const maxDuration = 300;

const schema = z.object({
  arrivalDate: z.iso.date("Enter the arrival date"),
  items: z.array(z.object({ id: z.uuid(), receivedQuantity: z.number().int("Quantity must be a whole number").min(0) })),
});

// Adds the shipment to Distribution stock as one "China" bill at landed cost
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return importsRoute(async () => {
    const v = schema.parse(await request.json());
    const result = await receiveShipment((await params).id, v.arrivalDate, new Map(v.items.map((i) => [i.id, i.receivedQuantity])));
    clearProfitCache();
    return result;
  });
}
