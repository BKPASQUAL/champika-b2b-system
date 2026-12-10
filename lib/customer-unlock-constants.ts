// Client-safe constants for customer overdue unlocks (no server imports here).

/** How many invoices one "pay to lorry" unlock allows before the customer locks again. */
export const PAY_ON_DELIVERY_MAX_INVOICES = 4;

/** Hours a "pay to lorry" auto-unlock stays valid. */
export const PAY_ON_DELIVERY_VALID_HOURS = 48;

/**
 * A promise must include the oldest overdue bill, OR cover at least this share of the
 * customer's total overdue amount (so a rep cannot promise only a small bill).
 */
export const PAY_ON_DELIVERY_MIN_SHARE = 0.5;

/** Days a customer cannot use "pay to lorry" after breaking a promise. */
export const PAY_ON_DELIVERY_BROKEN_BAN_DAYS = 30;

/**
 * Checks the bills a rep picked for a "pay to lorry" promise.
 * `overdue` is every overdue bill of the customer; `selectedIds` the picked ones.
 */
export function checkPayToLorryCoverage(
  overdue: Array<{ id: string; invoiceNo: string; dueAmount: number; daysOverdue: number }>,
  selectedIds: string[]
): { ok: boolean; message?: string; oldest?: { id: string; invoiceNo: string }; minAmount: number } {
  const total = overdue.reduce((s, o) => s + (Number(o.dueAmount) || 0), 0);
  const minAmount = Math.round(total * PAY_ON_DELIVERY_MIN_SHARE * 100) / 100;
  const oldest = overdue.reduce<(typeof overdue)[number] | null>(
    (best, o) => (!best || o.daysOverdue > best.daysOverdue ? o : best),
    null
  );
  if (selectedIds.length === 0) return { ok: false, minAmount, oldest: oldest || undefined };

  const picked = overdue.filter((o) => selectedIds.includes(o.id));
  const pickedTotal = picked.reduce((s, o) => s + (Number(o.dueAmount) || 0), 0);
  const hasOldest = !oldest || selectedIds.includes(oldest.id);
  if (hasOldest || pickedTotal + 0.01 >= minAmount) {
    return { ok: true, minAmount, oldest: oldest || undefined };
  }
  return {
    ok: false,
    minAmount,
    oldest: oldest || undefined,
    message: `Include the oldest bill ${oldest?.invoiceNo}, or promise at least LKR ${minAmount.toLocaleString()} (${Math.round(
      PAY_ON_DELIVERY_MIN_SHARE * 100
    )}% of the total overdue).`,
  };
}
