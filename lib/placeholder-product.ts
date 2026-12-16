// "Test Item 1" (SKU TE-0001) is used to enter old bills as one amount,
// e.g. 100,000 × Rs 1 or 1 × Rs 115,720. It is not real stock, so its cost
// must never come from FIFO batches. Owner's rule (2026-12-16): its cost always
// equals its sale price, so these bills show no profit and no loss.
export const PLACEHOLDER_PRODUCT_IDS = new Set<string>([
  "aaeab5b1-613a-414f-b111-18830e9e92c2", // Test Item 1 · TE-0001
]);

export function isPlaceholderProduct(productId?: string | null): boolean {
  return !!productId && PLACEHOLDER_PRODUCT_IDS.has(productId);
}

/** Cost per unit = what was charged per unit (line total ÷ paid + free qty). */
export function placeholderUnitCost(line: {
  quantity?: number | string | null;
  freeQuantity?: number | string | null;
  total?: number | string | null;
  unitPrice?: number | string | null;
}): number {
  const units = (Number(line.quantity) || 0) + (Number(line.freeQuantity) || 0);
  const total = Number(line.total);
  if (units > 0 && Number.isFinite(total)) return total / units;
  return Number(line.unitPrice) || 0;
}
