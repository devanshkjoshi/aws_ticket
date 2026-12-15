-- ============================================================
-- Swag / T-Shirt & Lunch Counter Tracking (Double-Claim Prevention)
-- ============================================================

ALTER TABLE IF EXISTS passes
  ADD COLUMN IF NOT EXISTS swag_claimed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS swag_claimed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lunch_claimed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS lunch_claimed_at TIMESTAMPTZ;

ALTER TABLE IF EXISTS entry_logs
  ADD COLUMN IF NOT EXISTS scan_type TEXT DEFAULT 'ENTRY';
