// Splits a purchase bill's extra discount (bill-level cash / additional discount) over its lines
// and returns each line's actual unit cost (cost per unit incl. free qty, after the discount).
//
// Normal case: the extra discount is shared in proportion to each line's total.
// A line may send its own `actualUnitCost` (e.g. an Orange bill where a few items get a
// different Cash / Additional %). Those lines keep their own cost; whatever extra discount
// is left over is shared among the other lines as before.

export interface ExtraDiscountLine {
  quantity: number;
  freeQuantity: number;
  unitPrice: number;
  total: number;
  actualUnitCost?: number;
}

export function actualUnitCosts(items: ExtraDiscountLine[], extraDiscount: number): number[] {
  const hasOwn = (i: ExtraDiscountLine) => typeof i.actualUnitCost === "number" && isFinite(i.actualUnitCost);

  // Discount already taken by lines that set their own cost
  const ownDiscount = items
    .filter(hasOwn)
    .reduce((s, i) => s + (i.total - (i.actualUnitCost as number) * (i.quantity + i.freeQuantity)), 0);
  const restSubtotal = items.filter((i) => !hasOwn(i)).reduce((s, i) => s + i.total, 0);
  const restDiscount = Math.max(0, (extraDiscount || 0) - ownDiscount);

  return items.map((item) => {
    const totalQty = item.quantity + item.freeQuantity;
    if (hasOwn(item)) return item.actualUnitCost as number;
    const share = restSubtotal > 0 ? (item.total / restSubtotal) * restDiscount : 0;
    return totalQty > 0 ? (item.total - share) / totalQty : item.unitPrice;
  });
}
