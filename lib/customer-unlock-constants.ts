// Client-safe constants for customer overdue unlocks (no server imports here).

/** How many invoices one "pay to lorry" unlock allows before the customer locks again. */
export const PAY_ON_DELIVERY_MAX_INVOICES = 4;

/** Hours a "pay to lorry" auto-unlock stays valid. */
export const PAY_ON_DELIVERY_VALID_HOURS = 48;
