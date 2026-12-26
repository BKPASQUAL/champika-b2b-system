// Landed cost of a China shipment: what each unit really costs in the warehouse (LKR).
//
//   goods cost   = quantity ordered × supplier price × exchange rate
//   other costs  = freight, duty, clearing… shared over the items by value, volume or quantity
//   landed unit  = (goods + share of other costs) ÷ units that arrived
//
// Short or damaged units make the units that arrived dearer. An item that did not arrive at
// all still cost money, so its goods cost is shared over the rest by value.
// Pure functions: used by the API (real costing) and the browser (live preview).

export type Currency = "CNY" | "USD" | "LKR";
export type SplitBy = "value" | "cbm" | "qty";
export type Rates = { rateCny: number; rateUsd: number };

export type CostingItem = {
  quantity: number;
  receivedQuantity?: number | null;
  currency: Currency;
  unitPrice: number;
  cbm: number;
};
export type CostingCost = { currency: Currency; amount: number; splitBy: SplitBy };

export const CURRENCY_LABEL: Record<Currency, string> = { CNY: "RMB", USD: "USD", LKR: "Rs" };
export const COST_TYPES = [
  "Sea freight", "Air freight", "Duty & taxes", "Clearing agent", "Port charges",
  "Local transport", "China transport", "Bank charges", "Commission", "Insurance", "Other",
];

const n = (v: unknown) => Number(v) || 0;

export function rateOf(currency: Currency, r: Rates): number {
  return currency === "LKR" ? 1 : currency === "USD" ? n(r.rateUsd) : n(r.rateCny);
}

export function landedCosts(items: CostingItem[], costs: CostingCost[], rates: Rates) {
  const lines = items.map((i) => {
    const units = i.receivedQuantity ?? i.quantity;
    return {
      units: n(units),
      goods: n(i.quantity) * n(i.unitPrice) * rateOf(i.currency, rates),
      cbm: n(i.cbm),
      share: 0,
    };
  });
  const arrived = lines.filter((l) => l.units > 0);

  const spread = (amount: number, by: SplitBy) => {
    if (!amount || !arrived.length) return;
    const weight = (l: (typeof lines)[number], b: SplitBy) => (b === "cbm" ? l.cbm : b === "qty" ? l.units : l.goods);
    // Nothing entered to split by (e.g. no CBM yet): fall back to value, then quantity
    const basis = ([by, "value", "qty"] as SplitBy[]).find((b) => arrived.some((l) => weight(l, b) > 0))!;
    const total = arrived.reduce((s, l) => s + weight(l, basis), 0);
    for (const l of arrived) l.share += (amount * weight(l, basis)) / total;
  };

  const missing = lines.filter((l) => l.units <= 0).reduce((s, l) => s + l.goods, 0);
  spread(missing, "value");
  let otherTotal = 0;
  for (const c of costs) {
    const lkr = n(c.amount) * rateOf(c.currency, rates);
    otherTotal += lkr;
    spread(lkr, c.splitBy);
  }

  const goodsTotal = lines.reduce((s, l) => s + l.goods, 0);

  const missingRates = (["CNY", "USD"] as Currency[]).filter(
    (c) => rateOf(c, rates) <= 0 &&
      (items.some((i) => i.currency === c && n(i.unitPrice) > 0) || costs.some((x) => x.currency === c && n(x.amount) > 0)),
  );
  const cbmMissing =
    costs.some((c) => c.splitBy === "cbm" && n(c.amount) > 0) && lines.some((l) => l.units > 0 && l.cbm <= 0);

  return {
    lines: lines.map((l) => ({
      units: l.units,
      goods: l.goods,
      otherShare: l.units > 0 ? l.share : 0,
      landedTotal: l.units > 0 ? l.goods + l.share : 0,
      landedUnit: l.units > 0 ? (l.goods + l.share) / l.units : 0,
    })),
    goodsTotal,
    otherTotal,
    landedTotal: goodsTotal + otherTotal,
    totalCbm: lines.reduce((s, l) => s + l.cbm, 0),
    missingRates,
    cbmMissing,
  };
}
