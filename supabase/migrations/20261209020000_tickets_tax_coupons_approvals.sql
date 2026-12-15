-- =========================================================================
-- AWS SBG LJIET — Taxes, Convenience Fees, Coupons, Approvals & Ticket Pricing
-- =========================================================================

-- 1. Events: Tax & Convenience Fee settings
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS convenience_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_rate_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_label TEXT NOT NULL DEFAULT 'GST',
  ADD COLUMN IF NOT EXISTS tax_apply_on TEXT NOT NULL DEFAULT 'TICKET_AND_FEE';

-- 2. Pass Types: Per-tier Organizer Approval requirement
ALTER TABLE public.pass_types
  ADD COLUMN IF NOT EXISTS requires_approval BOOLEAN NOT NULL DEFAULT false;

-- 3. Bookings: Pricing breakdown (numeric for decimals), Coupon, Approval workflow
ALTER TABLE public.bookings
  DROP CONSTRAINT IF EXISTS bookings_status_check;

ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_status_check
  CHECK (status IN ('PENDING', 'PENDING_APPROVAL', 'APPROVED_UNPAID', 'CONFIRMED', 'CANCELLED', 'FAILED'));

ALTER TABLE public.bookings
  ALTER COLUMN amount TYPE NUMERIC(10,2) USING amount::numeric(10,2);

ALTER TABLE public.payments
  ALTER COLUMN amount TYPE NUMERIC(10,2) USING amount::numeric(10,2);

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS base_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS coupon_code TEXT,
  ADD COLUMN IF NOT EXISTS convenience_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_breakdown_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS approval_token TEXT,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS approval_note TEXT;

CREATE INDEX IF NOT EXISTS idx_bookings_approval_token ON public.bookings(approval_token);

-- 4. Discount Coupons table
CREATE TABLE IF NOT EXISTS public.discount_coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL,
  event_id UUID REFERENCES public.events(id) ON DELETE CASCADE,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('PERCENT', 'FIXED')),
  discount_value NUMERIC(10,2) NOT NULL DEFAULT 0,
  min_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  max_uses INTEGER NOT NULL DEFAULT 0,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_coupon_code_per_event
  ON public.discount_coupons (UPPER(code), COALESCE(event_id, '00000000-0000-0000-0000-000000000000'::uuid));

CREATE INDEX IF NOT EXISTS idx_discount_coupons_code ON public.discount_coupons(UPPER(code));

-- Seed one helpful demo coupon for AWS community testing
INSERT INTO public.discount_coupons (code, event_id, discount_type, discount_value, min_amount, max_uses, is_active)
SELECT 'AWSSBG20', NULL, 'PERCENT', 20, 100, 100, true
WHERE NOT EXISTS (SELECT 1 FROM public.discount_coupons WHERE UPPER(code) = 'AWSSBG20' AND event_id IS NULL);

NOTIFY pgrst, 'reload schema';
