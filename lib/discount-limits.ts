// Price-floor rules per product category / sub-category, checked on Pending orders.
// Free items always count: the "real" price is line total ÷ (qty + free).
//
// mode "mrp":   real discount off MRP must not exceed maxDiscountPercent.
//               e.g. 30% + 12 free 1 ≈ 35.4% is OK under 35.5%,
//               but 35.4% + 12 free 1 ≈ 40.4% is flagged.
// mode "price": real unit price must not go below the product's own selling price.

export type DiscountLimitMatch = "category" | "subCategory";
export type DiscountLimitMode = "mrp" | "price";

export interface DiscountLimit {
  match: DiscountLimitMatch;
  name: string;
  mode: DiscountLimitMode;
  maxDiscountPercent?: number; // only for mode "mrp"
}

export const DISCOUNT_LIMITS_KEY = "category_discount_limits";

export const DEFAULT_DISCOUNT_LIMITS: DiscountLimit[] = [
  { match: "subCategory", name: "Electrical Protection and Control", mode: "mrp", maxDiscountPercent: 35.5 },
  { match: "category", name: "Lighting", mode: "price" },
];

/** Accepts the current shape and the older { subCategory, maxDiscountPercent } shape. */
export function normalizeDiscountLimits(raw: unknown): DiscountLimit[] {
  if (!Array.isArray(raw)) return [];
  const out: DiscountLimit[] = [];
  for (const r of raw as any[]) {
    const legacy = r?.subCategory !== undefined && r?.name === undefined;
    const match: DiscountLimitMatch = legacy ? "subCategory" : r?.match === "category" ? "category" : "subCategory";
    const name = String(legacy ? r.subCategory : r?.name || "").trim();
    const mode: DiscountLimitMode = legacy ? "mrp" : r?.mode === "price" ? "price" : "mrp";
    if (!name) continue;
    if (mode === "mrp") {
      const pct = Number(r?.maxDiscountPercent);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) continue;
      out.push({ match, name, mode, maxDiscountPercent: pct });
    } else {
      out.push({ match, name, mode });
    }
  }
  return out;
}

export interface DiscountLimitCheck {
  mode: DiscountLimitMode;
  ruleName: string;
  realUnitPrice: number; // line total ÷ (qty + free)
  minUnitPrice: number;
  realDiscountPercent?: number; // mode "mrp"
  maxDiscountPercent?: number; // mode "mrp"
  minLineTotal: number;
  shortBy: number; // how much below the minimum the line total is
}

interface CheckLine {
  category?: string | null;
  subCategory?: string | null;
  mrp?: number | null;
  sellingPrice?: number | null;
  qty: number;
  free?: number | null;
  total: number;
}

const norm = (s?: string | null) => (s || "").trim().toLowerCase();

/** A sub-category rule wins over a category rule. */
function findRule(line: CheckLine, limits: DiscountLimit[]): DiscountLimit | undefined {
  const sub = norm(line.subCategory);
  const cat = norm(line.category);
  return (
    (sub && limits.find((l) => l.match === "subCategory" && norm(l.name) === sub)) ||
    (cat && limits.find((l) => l.match === "category" && norm(l.name) === cat)) ||
    undefined
  );
}

/** Returns a result when the line is below its rule's floor, otherwise null. */
export function checkDiscountLimit(line: CheckLine, limits: DiscountLimit[]): DiscountLimitCheck | null {
  const rule = findRule(line, limits);
  if (!rule) return null;

  const units = (Number(line.qty) || 0) + (Number(line.free) || 0);
  if (units <= 0) return null;
  const total = Number(line.total) || 0;
  const realUnitPrice = total / units;

  if (rule.mode === "mrp") {
    const mrp = Number(line.mrp) || 0;
    const max = Number(rule.maxDiscountPercent);
    if (mrp <= 0 || !Number.isFinite(max)) return null;
    const realDiscountPercent = (1 - total / (mrp * units)) * 100;
    // 0.01% tolerance so price rounding does not flag a correct line
    if (realDiscountPercent <= max + 0.01) return null;
    const minUnitPrice = mrp * (1 - max / 100);
    const minLineTotal = minUnitPrice * units;
    return {
      mode: "mrp",
      ruleName: rule.name,
      realUnitPrice,
      minUnitPrice,
      realDiscountPercent,
      maxDiscountPercent: max,
      minLineTotal,
      shortBy: minLineTotal - total,
    };
  }

  const minUnitPrice = Number(line.sellingPrice) || 0;
  if (minUnitPrice <= 0) return null;
  const minLineTotal = minUnitPrice * units;
  // 1-cent-per-unit tolerance for rounding
  if (total >= minLineTotal - 0.01 * units) return null;
  return {
    mode: "price",
    ruleName: rule.name,
    realUnitPrice,
    minUnitPrice,
    minLineTotal,
    shortBy: minLineTotal - total,
  };
}
