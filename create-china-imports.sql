-- China Imports portal: China suppliers, shipments, shipment costs, supplier payments.
-- Run once in Supabase → SQL Editor. Safe to run again. Nothing existing is changed.

-- 1. The portal (so staff can be given access to it in Users)
INSERT INTO public.businesses (id, name, description)
VALUES ('c41a0e5d-7b62-4f0e-9d35-2f8a6b1c7e90', 'China Imports', 'China suppliers and shipments')
ON CONFLICT (id) DO NOTHING;

-- 2. China suppliers (private: Distribution only ever sees one supplier, "China")
CREATE TABLE IF NOT EXISTS public.import_suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  contact_person TEXT,
  phone TEXT,
  wechat TEXT,
  email TEXT,
  city TEXT,
  products_note TEXT,
  notes TEXT,
  currency TEXT NOT NULL DEFAULT 'CNY' CHECK (currency IN ('CNY', 'USD', 'LKR')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Shipments
CREATE TABLE IF NOT EXISTS public.import_shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_no TEXT NOT NULL UNIQUE,
  name TEXT,
  status TEXT NOT NULL DEFAULT 'Planned'
    CHECK (status IN ('Planned', 'Ordered', 'Shipped', 'Arrived', 'Receiving', 'Received', 'Cancelled')),
  planned_date DATE,      -- planned shipping date / month
  shipped_date DATE,
  eta_date DATE,
  arrival_date DATE,      -- date the stock was added
  container_no TEXT,
  forwarder TEXT,
  rate_cny NUMERIC NOT NULL DEFAULT 0 CHECK (rate_cny >= 0),  -- LKR for 1 RMB
  rate_usd NUMERIC NOT NULL DEFAULT 0 CHECK (rate_usd >= 0),  -- LKR for 1 USD
  notes TEXT,
  -- The "China" bill this shipment created in Distribution when it was received
  received_purchase_id UUID REFERENCES public.purchases(id) ON DELETE SET NULL,
  received_at TIMESTAMPTZ,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Items in a shipment
CREATE TABLE IF NOT EXISTS public.import_shipment_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES public.import_shipments(id) ON DELETE CASCADE,
  supplier_id UUID REFERENCES public.import_suppliers(id) ON DELETE RESTRICT,
  product_id UUID REFERENCES public.products(id) ON DELETE RESTRICT,  -- may be empty while planning
  item_name TEXT NOT NULL,
  quantity NUMERIC NOT NULL CHECK (quantity > 0),
  received_quantity NUMERIC CHECK (received_quantity >= 0),
  currency TEXT NOT NULL DEFAULT 'CNY' CHECK (currency IN ('CNY', 'USD', 'LKR')),
  unit_price NUMERIC NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  cbm NUMERIC NOT NULL DEFAULT 0 CHECK (cbm >= 0),                    -- volume of the whole line
  selling_price NUMERIC CHECK (selling_price >= 0),
  purchase_id UUID REFERENCES public.purchases(id) ON DELETE SET NULL, -- Distribution bill holding this stock
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_import_items_shipment ON public.import_shipment_items(shipment_id);
CREATE INDEX IF NOT EXISTS idx_import_items_supplier ON public.import_shipment_items(supplier_id);
CREATE INDEX IF NOT EXISTS idx_import_items_purchase ON public.import_shipment_items(purchase_id);

-- 5. Other costs of a shipment (freight, duty, clearing, transport…)
CREATE TABLE IF NOT EXISTS public.import_shipment_costs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES public.import_shipments(id) ON DELETE CASCADE,
  cost_type TEXT NOT NULL,
  description TEXT,
  currency TEXT NOT NULL DEFAULT 'LKR' CHECK (currency IN ('CNY', 'USD', 'LKR')),
  amount NUMERIC NOT NULL CHECK (amount >= 0),
  split_by TEXT NOT NULL DEFAULT 'value' CHECK (split_by IN ('value', 'cbm', 'qty')),
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_import_costs_shipment ON public.import_shipment_costs(shipment_id);

-- 6. Money sent to China suppliers
CREATE TABLE IF NOT EXISTS public.import_supplier_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID NOT NULL REFERENCES public.import_suppliers(id) ON DELETE RESTRICT,
  shipment_id UUID REFERENCES public.import_shipments(id) ON DELETE SET NULL,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  currency TEXT NOT NULL DEFAULT 'CNY' CHECK (currency IN ('CNY', 'USD', 'LKR')),
  amount NUMERIC NOT NULL CHECK (amount > 0),
  rate NUMERIC NOT NULL DEFAULT 1 CHECK (rate > 0),  -- LKR for 1 unit of the currency
  reference TEXT,
  notes TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_import_payments_supplier ON public.import_supplier_payments(supplier_id);

-- 7. Only the server (after checking the login) may read these tables
ALTER TABLE public.import_suppliers         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_shipments         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_shipment_items    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_shipment_costs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_supplier_payments ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
