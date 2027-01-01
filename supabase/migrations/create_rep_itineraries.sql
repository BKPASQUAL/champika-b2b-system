-- Rep Monthly Itinerary Tables
-- Allows sales reps to plan routes/areas for every day of a month (marking Working vs Off/Leave/Holiday),
-- submit for review, and allows Admin & Office Distribution to view, approve, reject, or edit itineraries.

CREATE TABLE IF NOT EXISTS rep_itineraries (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rep_id       UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  business_id  UUID,
  month        TEXT NOT NULL, -- Format: YYYY-MM (e.g. '2027-01')
  status       TEXT NOT NULL DEFAULT 'Draft', -- Draft | Submitted | Approved | Rejected
  submitted_at TIMESTAMPTZ,
  reviewed_by  UUID REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at  TIMESTAMPTZ,
  review_note  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_rep_itineraries_rep_month UNIQUE (rep_id, month),
  CONSTRAINT chk_rep_itineraries_status CHECK (status IN ('Draft', 'Submitted', 'Approved', 'Rejected'))
);

CREATE TABLE IF NOT EXISTS rep_itinerary_days (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  itinerary_id UUID NOT NULL REFERENCES rep_itineraries(id) ON DELETE CASCADE,
  plan_date    DATE NOT NULL, -- YYYY-MM-DD
  day_type     TEXT NOT NULL DEFAULT 'Working', -- Working | Off | Leave | Holiday
  route_area   TEXT,
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_rep_itinerary_days_date UNIQUE (itinerary_id, plan_date),
  CONSTRAINT chk_rep_itinerary_days_type CHECK (day_type IN ('Working', 'Off', 'Leave', 'Holiday'))
);

CREATE INDEX IF NOT EXISTS idx_rep_itineraries_month ON rep_itineraries(month);
CREATE INDEX IF NOT EXISTS idx_rep_itineraries_rep_id ON rep_itineraries(rep_id);
CREATE INDEX IF NOT EXISTS idx_rep_itineraries_status ON rep_itineraries(status);
CREATE INDEX IF NOT EXISTS idx_rep_itinerary_days_itinerary_id ON rep_itinerary_days(itinerary_id);
CREATE INDEX IF NOT EXISTS idx_rep_itinerary_days_plan_date ON rep_itinerary_days(plan_date);
