import { importsRoute, loadShipments } from "@/lib/import-server";

export const dynamic = "force-dynamic";

// Every item of every shipment: which shipment and supplier it came from, and its cost
export async function GET() {
  return importsRoute(async () =>
    (await loadShipments())
      .filter((s) => s.status !== "Cancelled")
      .flatMap((s) =>
        s.items.map((i) => ({
          id: i.id, name: i.productName ?? i.itemName, sku: i.sku ?? "", supplierName: i.supplierName ?? "",
          shipmentId: s.id, shipmentNo: s.shipmentNo, status: s.status, date: s.arrivalDate ?? s.etaDate ?? s.plannedDate,
          quantity: i.units, currency: i.currency, unitPrice: i.unitPrice, landedUnit: i.landedUnit,
          sellingPrice: i.currentSellingPrice,
        })),
      )
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")),
  );
}
