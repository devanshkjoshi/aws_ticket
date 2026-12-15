-- ============================================================
-- THE CELESTIA PARTY — Freshers' 2026 Database Schema & RPCs
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. EVENT SETTINGS
CREATE TABLE IF NOT EXISTS event_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_name TEXT NOT NULL DEFAULT 'THE CELESTIA PARTY',
  edition TEXT NOT NULL DEFAULT 'Freshers Party 2026',
  tagline TEXT NOT NULL DEFAULT 'NEW FACES · SAME CAMPUS · BIGGER STORIES',
  eyebrow TEXT NOT NULL DEFAULT 'A NIGHT TO BELONG',
  event_date DATE NOT NULL DEFAULT '2026-10-03',
  event_time TEXT NOT NULL DEFAULT '6:00 PM Onwards',
  venue_name TEXT NOT NULL DEFAULT 'Main Auditorium',
  venue_location TEXT NOT NULL DEFAULT 'ABC University',
  venue_map_url TEXT DEFAULT 'https://maps.google.com',
  sales_start_at TIMESTAMPTZ NOT NULL DEFAULT '2026-09-01 00:00:00+05:30',
  sales_end_at TIMESTAMPTZ NOT NULL DEFAULT '2026-10-03 17:00:00+05:30',
  is_sales_active BOOLEAN NOT NULL DEFAULT TRUE,
  total_capacity INTEGER NOT NULL DEFAULT 500,
  active_payment_provider TEXT NOT NULL DEFAULT 'razorpay',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. EVENT CONTENT
CREATE TABLE IF NOT EXISTS event_content (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_key TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT,
  content_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. PASS TYPES
CREATE TABLE IF NOT EXISTS pass_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL DEFAULT 'Regular Pass',
  price INTEGER NOT NULL DEFAULT 499, -- in INR
  description TEXT NOT NULL DEFAULT 'Access to all events, performances and fun activities.',
  capacity INTEGER NOT NULL DEFAULT 500,
  sold_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. BOOKINGS
CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  enrollment_id TEXT UNIQUE NOT NULL, -- canonical uppercase
  department TEXT NOT NULL,
  year_semester TEXT NOT NULL DEFAULT '1st Year',
  mobile_number TEXT NOT NULL,
  email TEXT NOT NULL,
  pass_type_id UUID REFERENCES pass_types(id) ON DELETE RESTRICT,
  amount INTEGER NOT NULL DEFAULT 499,
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CONFIRMED', 'CANCELLED', 'FAILED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bookings_enrollment ON bookings(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_bookings_email ON bookings(email);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);

-- 5. PAYMENTS
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL DEFAULT 'razorpay',
  provider_order_id TEXT UNIQUE NOT NULL,
  provider_payment_id TEXT UNIQUE,
  provider_signature TEXT,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'CREATED' CHECK (status IN ('CREATED', 'SUCCESS', 'FAILED')),
  raw_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(provider_order_id);
CREATE INDEX IF NOT EXISTS idx_payments_payment ON payments(provider_payment_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

-- 6. PASSES (Canonical confirmed tickets)
CREATE TABLE IF NOT EXISTS passes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID UNIQUE NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  pass_code TEXT UNIQUE NOT NULL, -- e.g. TCP26-8K4M7X
  qr_token TEXT UNIQUE NOT NULL,  -- opaque 64-char crypto hex string
  attendee_name TEXT NOT NULL,
  enrollment_id TEXT NOT NULL,
  pass_type_name TEXT NOT NULL DEFAULT 'Regular Pass',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'USED', 'REVOKED', 'CANCELLED')),
  entry_status TEXT NOT NULL DEFAULT 'NOT_ENTERED' CHECK (entry_status IN ('NOT_ENTERED', 'ENTERED')),
  entered_at TIMESTAMPTZ,
  entry_scanned_by UUID,
  pdf_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_passes_pass_code ON passes(pass_code);
CREATE INDEX IF NOT EXISTS idx_passes_qr_token ON passes(qr_token);
CREATE INDEX IF NOT EXISTS idx_passes_status ON passes(status);
CREATE INDEX IF NOT EXISTS idx_passes_entry_status ON passes(entry_status);

-- 7. ENTRY LOGS (Complete audit trail of every scan attempt)
CREATE TABLE IF NOT EXISTS entry_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pass_id UUID REFERENCES passes(id) ON DELETE SET NULL,
  qr_token_scanned TEXT NOT NULL,
  scan_result TEXT NOT NULL CHECK (scan_result IN ('SUCCESS', 'ALREADY_USED', 'INVALID')),
  scanned_by UUID,
  scanner_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_entry_logs_created_at ON entry_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_entry_logs_pass ON entry_logs(pass_id);
CREATE INDEX IF NOT EXISTS idx_entry_logs_token ON entry_logs(qr_token_scanned);

-- 8. ADMIN USERS
CREATE TABLE IF NOT EXISTS admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL DEFAULT 'organizer' CHECK (role IN ('super_admin', 'organizer', 'scanner')),
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. EMAIL SETTINGS (Super Admin Only)
CREATE TABLE IF NOT EXISTS email_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host TEXT NOT NULL DEFAULT 'smtp.gmail.com',
  port INTEGER NOT NULL DEFAULT 587,
  secure BOOLEAN NOT NULL DEFAULT FALSE,
  username TEXT NOT NULL DEFAULT '',
  password_encrypted TEXT NOT NULL DEFAULT '', -- write-only, masked in UI
  from_name TEXT NOT NULL DEFAULT 'THE CELESTIA PARTY',
  from_email TEXT NOT NULL DEFAULT 'thecelestiaparty@gmail.com',
  reply_to TEXT DEFAULT 'thecelestiaparty@gmail.com',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_tested_at TIMESTAMPTZ,
  last_status TEXT DEFAULT 'DISCONNECTED',
  last_error TEXT,
  total_sent INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. EMAIL LOGS
CREATE TABLE IF NOT EXISTS email_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('SENT', 'FAILED', 'TEST')),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. AUDIT LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- ATOMIC STORED PROCEDURE: verify_and_mark_entry
-- Row-level locking ensures exactly one valid scan under race condition
-- ============================================================
CREATE OR REPLACE FUNCTION verify_and_mark_entry(
  p_qr_token TEXT,
  p_scanned_by UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_pass RECORD;
BEGIN
  -- 1. Atomic row lock on matching pass
  SELECT * INTO v_pass
  FROM passes
  WHERE qr_token = p_qr_token
  FOR UPDATE;

  -- 2. If token does not exist -> INVALID
  IF NOT FOUND THEN
    INSERT INTO entry_logs (qr_token_scanned, scan_result, scanned_by, scanner_note)
    VALUES (p_qr_token, 'INVALID', p_scanned_by, 'Token not found');

    RETURN jsonb_build_object(
      'status', 'INVALID',
      'message', 'This pass could not be verified. Invalid QR code.'
    );
  END IF;

  -- 3. If already entered or used -> ALREADY_USED
  IF v_pass.entry_status = 'ENTERED' OR v_pass.status = 'USED' THEN
    INSERT INTO entry_logs (pass_id, qr_token_scanned, scan_result, scanned_by, scanner_note)
    VALUES (v_pass.id, p_qr_token, 'ALREADY_USED', p_scanned_by, 'Duplicate scan attempt');

    RETURN jsonb_build_object(
      'status', 'ALREADY_USED',
      'message', 'Pass has already been used for entry.',
      'attendee_name', v_pass.attendee_name,
      'enrollment_id', v_pass.enrollment_id,
      'pass_code', v_pass.pass_code,
      'pass_type', v_pass.pass_type_name,
      'entered_at', v_pass.entered_at
    );
  END IF;

  -- 4. If pass is revoked or cancelled -> INVALID
  IF v_pass.status != 'ACTIVE' THEN
    INSERT INTO entry_logs (pass_id, qr_token_scanned, scan_result, scanned_by, scanner_note)
    VALUES (v_pass.id, p_qr_token, 'INVALID', p_scanned_by, 'Pass status is ' || v_pass.status);

    RETURN jsonb_build_object(
      'status', 'INVALID',
      'message', 'Pass is no longer active (Status: ' || v_pass.status || ').'
    );
  END IF;

  -- 5. Mark pass as ENTERED & USED atomically
  UPDATE passes
  SET entry_status = 'ENTERED',
      status = 'USED',
      entered_at = NOW(),
      entry_scanned_by = p_scanned_by,
      updated_at = NOW()
  WHERE id = v_pass.id;

  -- 6. Log successful entry
  INSERT INTO entry_logs (pass_id, qr_token_scanned, scan_result, scanned_by)
  VALUES (v_pass.id, p_qr_token, 'SUCCESS', p_scanned_by);

  RETURN jsonb_build_object(
    'status', 'SUCCESS',
    'message', 'Valid Pass. Entry Allowed.',
    'attendee_name', v_pass.attendee_name,
    'enrollment_id', v_pass.enrollment_id,
    'pass_code', v_pass.pass_code,
    'pass_type', v_pass.pass_type_name,
    'entered_at', NOW()
  );
END;
$$;

-- ============================================================
-- SEED INITIAL CONFIGURATION
-- ============================================================
INSERT INTO event_settings (
  event_name, edition, tagline, eyebrow, event_date, event_time,
  venue_name, venue_location, venue_map_url,
  sales_start_at, sales_end_at, is_sales_active, total_capacity, active_payment_provider
)
SELECT
  'THE CELESTIA PARTY', 'Freshers Party 2026', 'NEW FACES · SAME CAMPUS · BIGGER STORIES',
  'A NIGHT TO BELONG', '2026-10-03', '6:00 PM Onwards',
  'Main Auditorium', 'ABC University', 'https://maps.google.com',
  '2026-09-01 00:00:00+05:30', '2026-10-03 17:00:00+05:30', TRUE, 500, 'razorpay'
WHERE NOT EXISTS (SELECT 1 FROM event_settings);

INSERT INTO pass_types (name, price, description, capacity, sold_count, is_active)
SELECT 'Regular Pass', 499, 'Access to all events, performances and fun activities.', 500, 0, TRUE
WHERE NOT EXISTS (SELECT 1 FROM pass_types);

INSERT INTO email_settings (
  host, port, secure, username, password_encrypted, from_name, from_email, is_active
)
SELECT 'smtp.gmail.com', 587, FALSE, '', '', 'THE CELESTIA PARTY', 'thecelestiaparty@gmail.com', TRUE
WHERE NOT EXISTS (SELECT 1 FROM email_settings);
