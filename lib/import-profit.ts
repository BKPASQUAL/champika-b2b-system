// Sales, cost and profit per China shipment.
//
// Invoices do not say which shipment an item came from, so this replays stock and sales with
// the same FIFO rules as the rest of the system (oldest stock is sold first) and reads which
// bill each sold unit came from. Nothing is written. Profit therefore agrees with the cost on
// the invoices and the Actual Profit report:
//   sales  = line total − its share of the invoice extra discount and cash discount
//   cost   = units × landed cost
import { supabaseAdmin } from "@/lib/supabase-admin";
import { rebuildFifoCosts, type FifoTake } from "@/lib/fifo-rebuild";
import { fetchAll, inBatches, loadShipments, type LoadedShipment } from "@/lib/import-server";

const num = (v: unknown) => Number(v) || 0;
const cashDiscount = (notes: string | null) => num(notes?.match(/\[CASH_DISCOUNT_AMOUNT:([\d.]+)\]/)?.[1]);

export type SalesTotals = {
  received: number; // units that came in
  sold: number;
  soldEarly: number; // part of sold: invoiced before this stock was entered
  remaining: number;
  sales: number;
  costOfSales: number;
  profit: number;
  stockCost: number; // landed cost of what is left
  stockSales: number; // what is left, at today's selling price
};
const empty = (): SalesTotals => ({
  received: 0, sold: 0, soldEarly: 0, remaining: 0, sales: 0, costOfSales: 0, profit: 0, stockCost: 0, stockSales: 0,
});
const add = (a: SalesTotals, b: SalesTotals, part = 1) => {
  for (const k of Object.keys(a) as (keyof SalesTotals)[]) a[k] += b[k] * part;
};

export async function shipmentProfit(only?: LoadedShipment[]) {
  const all = only ?? (await loadShipments());
  const stocked = all.filter((s) => s.status === "Received").flatMap((s) => s.items).filter((i) => i.purchaseId && i.productId);
  const billIds = new Set(stocked.map((i) => i.purchaseId!));
  const productIds = [...new Set(stocked.map((i) => i.productId!))];

  const takes: FifoTake[] = [];
  if (productIds.length) {
    await rebuildFifoCosts(productIds, {
      dryRun: true,
      onTake: (t) => {
        if (t.purchaseId && billIds.has(t.purchaseId)) takes.push(t);
      },
    });
  }

  // Invoice amounts of the sales found above
  const orderIds = [...new Set(takes.map((t) => t.orderId))];
  const chunks = Array.from({ length: Math.ceil(orderIds.length / 100) }, (_, i) => orderIds.slice(i * 100, i * 100 + 100));
  const subtotal = new Map<string, number>();
  const line = new Map<string, { total: number; units: number }>();
  const discount = new Map<string, number>();
  await inBatches(chunks, 4, async (ids) => {
    const [rows, orders] = await Promise.all([
      fetchAll((a, b) => supabaseAdmin.from("order_items").select("id, order_id, quantity, free_quantity, total_price")
        .in("order_id", ids).order("id").range(a, b)),
      fetchAll((a, b) => supabaseAdmin.from("orders").select("id, notes, extra_discount_amount").in("id", ids).order("id").range(a, b)),
    ]);
    rows.forEach((r: any) => {
      subtotal.set(r.order_id, (subtotal.get(r.order_id) || 0) + num(r.total_price));
      line.set(r.id, { total: num(r.total_price), units: num(r.quantity) + num(r.free_quantity) });
    });
    orders.forEach((o: any) => discount.set(o.id, num(o.extra_discount_amount) + cashDiscount(o.notes)));
  });

  // Totals per bill + product
  const byBill = new Map<string, SalesTotals>();
  for (const t of takes) {
    const key = `${t.purchaseId}|${t.productId}`;
    const x = byBill.get(key) ?? empty();
    const l = line.get(t.orderItemId);
    const sub = subtotal.get(t.orderId) || 0;
    const net = l ? l.total * (1 - (sub > 0 ? (discount.get(t.orderId) || 0) / sub : 0)) : 0;
    x.sold += t.units;
    if (t.saleKey < t.layerKey) x.soldEarly += t.units;
    x.sales += l && l.units > 0 ? (net * t.units) / l.units : 0;
    x.costOfSales += t.units * t.unitCost;
    byBill.set(key, x);
  }

  type SupplierTotals = SalesTotals & { supplierId: string | null; supplierName: string; landedTotal: number };
  const bySupplier = new Map<string, { row: SupplierTotals; shipments: Set<string> }>();

  const shipments = all.map((s) => {
    const { items, costs: _costs, landed, ...head } = s;
    const totals = empty();
    const groups = new Map<string, typeof items>();
    if (s.status === "Received") {
      items.forEach((i) => {
        if (!i.purchaseId || !i.productId || i.units <= 0) return;
        const k = `${i.purchaseId}|${i.productId}`;
        groups.set(k, [...(groups.get(k) || []), i]);
      });
    }
    const lines = [...groups].map(([key, its]) => {
      const t = { ...empty(), ...byBill.get(key) };
      const landedTotal = its.reduce((n, i) => n + i.landedTotal, 0);
      t.received = its.reduce((n, i) => n + i.units, 0);
      t.profit = t.sales - t.costOfSales;
      t.remaining = Math.max(0, t.received - t.sold);
      t.stockCost = t.remaining * (landedTotal / t.received);
      t.stockSales = t.remaining * its[0].currentSellingPrice;
      add(totals, t);
      its.forEach((i) => {
        const k = i.supplierId ?? "none";
        const sup = bySupplier.get(k) ?? {
          row: { supplierId: i.supplierId, supplierName: i.supplierName ?? "Supplier not set", landedTotal: 0, ...empty() },
          shipments: new Set<string>(),
        };
        sup.shipments.add(s.id);
        sup.row.landedTotal += i.landedTotal;
        for (const f of Object.keys(t) as (keyof SalesTotals)[]) sup.row[f] += t[f] * (i.units / t.received); // same item from two suppliers: shared by quantity
        bySupplier.set(k, sup);
      });
      return {
        productId: its[0].productId!, name: its[0].productName ?? its[0].itemName, sku: its[0].sku ?? "",
        suppliers: [...new Set(its.map((i) => i.supplierName).filter(Boolean))].join(", "),
        landedUnit: landedTotal / t.received, sellingPrice: its[0].currentSellingPrice, ...t,
      };
    });
    return {
      ...head, itemCount: items.length, goodsTotal: landed.goodsTotal, otherTotal: landed.otherTotal,
      landedTotal: landed.landedTotal, missingRates: landed.missingRates, ...totals, lines,
    };
  });

  return {
    shipments,
    suppliers: [...bySupplier.values()].map((x) => ({ ...x.row, shipments: x.shipments.size })).sort((a, b) => b.profit - a.profit),
  };
}
export type ShipmentProfitReport = Awaited<ReturnType<typeof shipmentProfit>>;

// The full report replays many invoices: reuse it for a minute, drop it after any import change.
let cached: { at: number; data: ShipmentProfitReport } | null = null;
export async function cachedShipmentProfit() {
  if (!cached || Date.now() - cached.at > 60_000) cached = { data: await shipmentProfit(), at: Date.now() };
  return cached.data;
}
export function clearProfitCache() {
  cached = null;
}
