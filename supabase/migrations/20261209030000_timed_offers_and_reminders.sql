-- =========================================================================
-- AWS Student Builder Group (LJIET Chapter) — Selling Windows & Timed Offers
-- =========================================================================

-- 1. Pass types: add pass-level selling start/end dates & early bird start date
ALTER TABLE public.pass_types
  ADD COLUMN IF NOT EXISTS sales_start_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sales_end_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS early_bird_starts_at TIMESTAMPTZ;

-- 2. Events: add time-based offers schedule JSONB (e.g. Early Bird, Flash Sale, Group Offer)
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS offers_json JSONB NOT NULL DEFAULT '[]'::jsonb;
