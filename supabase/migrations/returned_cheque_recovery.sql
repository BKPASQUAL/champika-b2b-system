-- =====================================================================
-- Returned cheques: pay them back from Payment Entry
-- A returned cheque stays cheque_status = 'Returned' (so every report keeps
-- treating its money as NOT received). These columns track paying it back:
--   return_fee        bank charge added to the customer for the returned cheque
--   return_fee_paid   how much of that fee has been paid
--   return_recovered  how much of the cheque amount has been paid back
--   return_settled_at set when the cheque + fee are fully paid ("Returned - Paid")
-- On the payment that pays it back:
--   recovers_payment_id  the returned cheque this payment pays back
--   is_return_fee        TRUE = this payment is the bank fee (not on the invoice)
-- Safe to re-run.
-- =====================================================================
ALTER TABLE payments ADD COLUMN IF NOT EXISTS return_fee_paid     NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS return_recovered    NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS return_settled_at   TIMESTAMPTZ;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS is_return_fee       BOOLEAN NOT NULL DEFAULT FALSE;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema='public' AND table_name='payments' AND column_name='recovers_payment_id') THEN
    ALTER TABLE payments ADD COLUMN recovers_payment_id UUID REFERENCES payments(id) ON DELETE SET NULL;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_payments_recovers ON payments(recovers_payment_id);

-- Return fee: LKR 150 per returned cheque (the app adds it when a cheque is marked Returned).
-- The first time this file runs (column does not exist yet), cheques that are already
-- returned and still owed get the LKR 150 fee too — one fee per cheque number — and it is
-- added to the customer's outstanding balance. Re-running the file does NOT charge again.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema='public' AND table_name='payments' AND column_name='return_fee') THEN
    ALTER TABLE payments ADD COLUMN return_fee NUMERIC(12,2) NOT NULL DEFAULT 0;

    WITH charged AS (
      SELECT DISTINCT ON (p.customer_id, COALESCE(p.cheque_no, p.id::text)) p.id, p.customer_id
      FROM payments p
      JOIN invoices i ON i.id = p.invoice_id
      WHERE p.cheque_status = 'Returned'
        AND COALESCE(p.is_cancelled, FALSE) = FALSE
        AND i.status::text IS DISTINCT FROM 'Paid'
        AND COALESCE(i.total_amount, 0) - COALESCE(i.paid_amount, 0) > 0
      ORDER BY p.customer_id, COALESCE(p.cheque_no, p.id::text), p.payment_date, p.id
    ), upd AS (
      UPDATE payments SET return_fee = 150 WHERE id IN (SELECT id FROM charged)
      RETURNING customer_id
    )
    UPDATE customers c
       SET outstanding_balance = COALESCE(c.outstanding_balance, 0) + x.fee
      FROM (SELECT customer_id, COUNT(*) * 150 AS fee FROM upd WHERE customer_id IS NOT NULL GROUP BY customer_id) x
     WHERE c.id = x.customer_id;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_payments_returned_open
  ON payments(customer_id) WHERE cheque_status = 'Returned' AND return_settled_at IS NULL;
