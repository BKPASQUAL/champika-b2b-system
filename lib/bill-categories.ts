export const BILL_CATEGORIES_SETTING_KEY = "bill_discount_categories";

export type BillCategoryColor = "sky" | "emerald" | "violet" | "amber" | "rose";

export interface BillDiscountCategory {
  id: string;
  name: string;
  code: string;
  color: BillCategoryColor;
  isActive: boolean;
  countsTowardTarget: boolean;
  // Matching rules (product matches if ANY non-empty rule matches)
  suppliers: string[];
  productCategories: string[];
  productIds: string[];
  // Discount rules
  tier1Min: number;
  tier1Percent: number;
  tier2Min: number;
  tier2Percent: number;
  cashDiscountPercent: number;
}

export interface ProductLike {
  id?: string;
  productId?: string;
  supplier?: string | null;
  supplier_name?: string | null;
  category?: string | null;
}

export const DEFAULT_BILL_CATEGORIES: BillDiscountCategory[] = [
  {
    id: "ch-default",
    name: "CH Bill",
    code: "CH",
    color: "sky",
    isActive: true,
    countsTowardTarget: true,
    suppliers: ["China"],
    productCategories: [],
    productIds: [],
    tier1Min: 50000,
    tier1Percent: 2,
    tier2Min: 100000,
    tier2Percent: 4,
    cashDiscountPercent: 20,
  },
];

function norm(s?: string | null): string {
  return (s || "").trim().toLowerCase();
}

/**
 * Returns true if a product belongs to a given BillDiscountCategory.
 * Matches if:
 *  - product ID is explicitly listed in `productIds`, OR
 *  - product supplier matches any supplier in `suppliers`, OR
 *  - product category matches any category in `productCategories`.
 */
export function doesProductMatchCategory(
  product: ProductLike,
  cat: BillDiscountCategory
): boolean {
  const pid = product.productId || product.id || "";
  if (pid && cat.productIds.length > 0 && cat.productIds.includes(pid)) {
    return true;
  }

  const sup = norm(product.supplier ?? product.supplier_name);
  if (sup && cat.suppliers.length > 0) {
    const matchedSup = cat.suppliers.some((s) => {
      const target = norm(s);
      if (!target) return false;
      if (target === "china" || target === "ch") {
        return sup.includes("china") || sup === "ch";
      }
      return sup === target || sup.includes(target);
    });
    if (matchedSup) return true;
  }

  const prodCat = norm(product.category);
  if (prodCat && cat.productCategories.length > 0) {
    const matchedCat = cat.productCategories.some((c) => norm(c) === prodCat);
    if (matchedCat) return true;
  }

  return false;
}

/**
 * Given the current bill items and active categories, returns the first active category
 * that ALL items belong to (or null if items are empty or mixed across categories).
 */
export function detectBillCategory(
  items: ProductLike[],
  categories: BillDiscountCategory[],
  preferredCategoryId?: string | null
): BillDiscountCategory | null {
  const active = categories.filter((c) => c.isActive);
  if (active.length === 0) return null;

  if (preferredCategoryId) {
    const pref = active.find((c) => c.id === preferredCategoryId);
    if (pref && (items.length === 0 || items.every((it) => doesProductMatchCategory(it, pref)))) {
      return pref;
    }
  }

  if (items.length === 0) return null;

  for (const cat of active) {
    if (items.every((it) => doesProductMatchCategory(it, cat))) {
      return cat;
    }
  }

  return null;
}

/**
 * Computes the automatic extra/volume tier discount % for a category and subtotal.
 */
export function getCategoryTierDiscount(
  cat: BillDiscountCategory | null,
  subtotal: number
): number {
  if (!cat) return 0;
  if (cat.tier2Min > 0 && cat.tier2Percent > 0 && subtotal >= cat.tier2Min) {
    return cat.tier2Percent;
  }
  if (cat.tier1Min > 0 && cat.tier1Percent > 0 && subtotal >= cat.tier1Min) {
    return cat.tier1Percent;
  }
  return 0;
}

export const CATEGORY_COLOR_THEME: Record<
  BillCategoryColor,
  {
    label: string;
    pageClass: string;
    bannerClass: string;
    cardClass: string;
    dotBg: string;
    dotPing: string;
    titleText: string;
    subText: string;
    badgeSolid: string;
    badgeSoft: string;
    tierActive: string;
    tierInactive: string;
    toggleActive: string;
    toggleIdle: string;
    mobileBar: string;
    summaryBox: string;
  }
> = {
  sky: {
    label: "Light Blue",
    pageClass: "bill-cat-sky-active",
    bannerClass: "bill-cat-sky-banner",
    cardClass: "bill-cat-sky-card",
    dotBg: "bg-sky-600",
    dotPing: "bg-sky-500",
    titleText: "text-sky-950",
    subText: "text-sky-900",
    badgeSolid: "bg-sky-600 text-white",
    badgeSoft: "bg-sky-100 text-sky-800 border-sky-200",
    tierActive: "bg-sky-500 text-white border-sky-500 shadow-xs",
    tierInactive: "bg-sky-50 text-sky-700 border-sky-200",
    toggleActive: "border-sky-400 bg-sky-50/90 ring-1 ring-sky-300 text-sky-950",
    toggleIdle: "border-sky-200/80 bg-white hover:bg-sky-50/50 text-slate-800",
    mobileBar: "bg-sky-50/95 border-sky-300",
    summaryBox: "bg-sky-50/80 border-sky-200/80 text-sky-900",
  },
  emerald: {
    label: "Light Green",
    pageClass: "bill-cat-emerald-active",
    bannerClass: "bill-cat-emerald-banner",
    cardClass: "bill-cat-emerald-card",
    dotBg: "bg-emerald-600",
    dotPing: "bg-emerald-500",
    titleText: "text-emerald-950",
    subText: "text-emerald-900",
    badgeSolid: "bg-emerald-600 text-white",
    badgeSoft: "bg-emerald-100 text-emerald-800 border-emerald-200",
    tierActive: "bg-emerald-600 text-white border-emerald-600 shadow-xs",
    tierInactive: "bg-emerald-50 text-emerald-700 border-emerald-200",
    toggleActive: "border-emerald-400 bg-emerald-50/90 ring-1 ring-emerald-300 text-emerald-950",
    toggleIdle: "border-emerald-200/80 bg-white hover:bg-emerald-50/50 text-slate-800",
    mobileBar: "bg-emerald-50/95 border-emerald-300",
    summaryBox: "bg-emerald-50/80 border-emerald-200/80 text-emerald-900",
  },
  violet: {
    label: "Light Purple",
    pageClass: "bill-cat-violet-active",
    bannerClass: "bill-cat-violet-banner",
    cardClass: "bill-cat-violet-card",
    dotBg: "bg-violet-600",
    dotPing: "bg-violet-500",
    titleText: "text-violet-950",
    subText: "text-violet-900",
    badgeSolid: "bg-violet-600 text-white",
    badgeSoft: "bg-violet-100 text-violet-800 border-violet-200",
    tierActive: "bg-violet-600 text-white border-violet-600 shadow-xs",
    tierInactive: "bg-violet-50 text-violet-700 border-violet-200",
    toggleActive: "border-violet-400 bg-violet-50/90 ring-1 ring-violet-300 text-violet-950",
    toggleIdle: "border-violet-200/80 bg-white hover:bg-violet-50/50 text-slate-800",
    mobileBar: "bg-violet-50/95 border-violet-300",
    summaryBox: "bg-violet-50/80 border-violet-200/80 text-violet-900",
  },
  amber: {
    label: "Light Amber",
    pageClass: "bill-cat-amber-active",
    bannerClass: "bill-cat-amber-banner",
    cardClass: "bill-cat-amber-card",
    dotBg: "bg-amber-600",
    dotPing: "bg-amber-500",
    titleText: "text-amber-950",
    subText: "text-amber-900",
    badgeSolid: "bg-amber-600 text-white",
    badgeSoft: "bg-amber-100 text-amber-800 border-amber-200",
    tierActive: "bg-amber-600 text-white border-amber-600 shadow-xs",
    tierInactive: "bg-amber-50 text-amber-700 border-amber-200",
    toggleActive: "border-amber-400 bg-amber-50/90 ring-1 ring-amber-300 text-amber-950",
    toggleIdle: "border-amber-200/80 bg-white hover:bg-amber-50/50 text-slate-800",
    mobileBar: "bg-amber-50/95 border-amber-300",
    summaryBox: "bg-amber-50/80 border-amber-200/80 text-amber-900",
  },
  rose: {
    label: "Light Rose",
    pageClass: "bill-cat-rose-active",
    bannerClass: "bill-cat-rose-banner",
    cardClass: "bill-cat-rose-card",
    dotBg: "bg-rose-600",
    dotPing: "bg-rose-500",
    titleText: "text-rose-950",
    subText: "text-rose-900",
    badgeSolid: "bg-rose-600 text-white",
    badgeSoft: "bg-rose-100 text-rose-800 border-rose-200",
    tierActive: "bg-rose-600 text-white border-rose-600 shadow-xs",
    tierInactive: "bg-rose-50 text-rose-700 border-rose-200",
    toggleActive: "border-rose-400 bg-rose-50/90 ring-1 ring-rose-300 text-rose-950",
    toggleIdle: "border-rose-200/80 bg-white hover:bg-rose-50/50 text-slate-800",
    mobileBar: "bg-rose-50/95 border-rose-300",
    summaryBox: "bg-rose-50/80 border-rose-200/80 text-rose-900",
  },
};
