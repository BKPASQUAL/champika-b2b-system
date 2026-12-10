-- Duplicate bill protection.
-- Every "Save bill" press sends a client_request_id. If the same save reaches the server
-- twice (weak connection, double tap, phone retried), the second one returns the bill that
-- was already made instead of creating a duplicate. The unique index makes this safe even
-- when both requests arrive at the same moment.
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS client_request_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_client_request_id
  ON public.orders (client_request_id)
  WHERE client_request_id IS NOT NULL;

-- Speeds up the "same customer, same amount in the last few minutes" check
CREATE INDEX IF NOT EXISTS idx_orders_customer_created_at
  ON public.orders (customer_id, created_at DESC);
