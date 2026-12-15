-- =========================================================================
-- AWS STUDENT BUILDER GROUP (LJIET Chapter)
-- Registration, Payment Verification, Ticket Distribution & CSV Import
-- Migration: 20261213000000_registration_ticket_platform.sql
-- =========================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -------------------------------------------------------------------------
-- 1. EVENTS: Ticket design & default email template configuration
-- -------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.events
  ADD COLUMN IF NOT EXISTS ticket_design_json JSONB NOT NULL DEFAULT '{
    "accentColor": "#FF9900",
    "secondaryColor": "#0972D3",
    "organizerBranding": "AWS Student Builder Group · LJIET",
    "bannerSubtitle": "Build on AWS · Talks, Labs & Community Networking",
    "footerNote": "Present this QR ticket at the registration desk with valid ID."
  }'::jsonb,
  ADD COLUMN IF NOT EXISTS default_email_template_id UUID;

-- -------------------------------------------------------------------------
-- 2. REGISTRATION FORMS (Google Forms Integration)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.registration_forms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  google_form_id TEXT NOT NULL,
  google_form_url TEXT DEFAULT '',
  webhook_secret TEXT NOT NULL,
  field_mapping_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  default_pass_category TEXT DEFAULT 'Builder Pass',
  default_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_synced_at TIMESTAMPTZ,
  last_sync_status TEXT NOT NULL DEFAULT 'NEVER' CHECK (last_sync_status IN ('NEVER', 'SUCCESS', 'PARTIAL', 'FAILED')),
  last_sync_error TEXT,
  total_synced_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_registration_forms_google_form_id
  ON public.registration_forms(google_form_id);
CREATE INDEX IF NOT EXISTS idx_registration_forms_event_id
  ON public.registration_forms(event_id);

-- -------------------------------------------------------------------------
-- 3. CSV IMPORTS (Bulk CSV Import History & Duplicate File Guard)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.csv_imports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  file_hash TEXT NOT NULL,
  admin_username TEXT NOT NULL,
  import_mode TEXT NOT NULL CHECK (import_mode IN ('ADD_NEW', 'SKIP_DUPLICATES', 'IMPORT_VALID')),
  column_mapping_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  total_rows INTEGER NOT NULL DEFAULT 0,
  valid_rows INTEGER NOT NULL DEFAULT 0,
  inserted_rows INTEGER NOT NULL DEFAULT 0,
  skipped_duplicates INTEGER NOT NULL DEFAULT 0,
  failed_rows INTEGER NOT NULL DEFAULT 0,
  invalid_rows INTEGER NOT NULL DEFAULT 0,
  report_rows_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_csv_imports_event_id ON public.csv_imports(event_id);
CREATE INDEX IF NOT EXISTS idx_csv_imports_file_hash ON public.csv_imports(event_id, file_hash);
CREATE INDEX IF NOT EXISTS idx_csv_imports_created_at ON public.csv_imports(created_at DESC);

-- -------------------------------------------------------------------------
-- 4. EXTEND BOOKINGS (Centralized Registrations Table)
-- -------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.bookings
  ADD COLUMN IF NOT EXISTS registration_code TEXT,
  ADD COLUMN IF NOT EXISTS registration_source TEXT NOT NULL DEFAULT 'DIRECT'
    CHECK (registration_source IN ('DIRECT', 'GOOGLE_FORM', 'CSV_IMPORT', 'ADMIN_MANUAL')),
  ADD COLUMN IF NOT EXISTS source_form_id UUID REFERENCES public.registration_forms(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS google_response_id TEXT,
  ADD COLUMN IF NOT EXISTS csv_import_id UUID REFERENCES public.csv_imports(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS college_institution TEXT NOT NULL DEFAULT 'LJIET',
  ADD COLUMN IF NOT EXISTS pass_category TEXT NOT NULL DEFAULT 'Builder Pass',
  ADD COLUMN IF NOT EXISTS num_passes INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS upi_transaction_id TEXT,
  ADD COLUMN IF NOT EXISTS payment_screenshot_url TEXT,
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION'
    CHECK (payment_status IN ('PENDING_VERIFICATION', 'VERIFIED', 'REJECTED', 'CLARIFICATION_REQUESTED')),
  ADD COLUMN IF NOT EXISTS ticket_status TEXT NOT NULL DEFAULT 'NOT_GENERATED'
    CHECK (ticket_status IN ('NOT_GENERATED', 'GENERATED', 'REVOKED')),
  ADD COLUMN IF NOT EXISTS email_status TEXT NOT NULL DEFAULT 'NOT_SENT'
    CHECK (email_status IN ('NOT_SENT', 'QUEUED', 'PROCESSING', 'SENT', 'DELIVERED', 'FAILED')),
  ADD COLUMN IF NOT EXISTS verified_by UUID,
  ADD COLUMN IF NOT EXISTS verified_by_name TEXT,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejected_by TEXT,
  ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS clarification_note TEXT,
  ADD COLUMN IF NOT EXISTS clarification_requested_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS internal_notes TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS raw_submission_json JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Backfill existing bookings cleanly so historical records have consistent statuses
UPDATE public.bookings
SET
  registration_code = COALESCE(registration_code, 'REG-' || UPPER(SUBSTRING(REPLACE(id::text, '-', ''), 1, 8))),
  payment_status = CASE
    WHEN status = 'CONFIRMED' THEN 'VERIFIED'
    WHEN status IN ('CANCELLED', 'FAILED') THEN 'REJECTED'
    ELSE 'PENDING_VERIFICATION'
  END,
  submitted_at = COALESCE(submitted_at, created_at)
WHERE registration_code IS NULL OR submitted_at IS NULL;

UPDATE public.bookings b
SET ticket_status = 'GENERATED'
WHERE EXISTS (SELECT 1 FROM public.passes p WHERE p.booking_id = b.id AND p.status != 'CANCELLED' AND p.status != 'REVOKED')
  AND b.ticket_status = 'NOT_GENERATED';

CREATE UNIQUE INDEX IF NOT EXISTS uniq_bookings_registration_code
  ON public.bookings(registration_code) WHERE registration_code IS NOT NULL;

-- Google Form response ID MUST be unique within its source form
CREATE UNIQUE INDEX IF NOT EXISTS uniq_bookings_source_form_response
  ON public.bookings(source_form_id, google_response_id)
  WHERE source_form_id IS NOT NULL AND google_response_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_bookings_payment_status ON public.bookings(payment_status);
CREATE INDEX IF NOT EXISTS idx_bookings_email_status ON public.bookings(email_status);
CREATE INDEX IF NOT EXISTS idx_bookings_ticket_status ON public.bookings(ticket_status);
CREATE INDEX IF NOT EXISTS idx_bookings_source ON public.bookings(registration_source);
CREATE INDEX IF NOT EXISTS idx_bookings_upi_txn ON public.bookings(upi_transaction_id) WHERE upi_transaction_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_bookings_event_email ON public.bookings(event_id, LOWER(email));

-- -------------------------------------------------------------------------
-- 5. REGISTRATION RESPONSES (Dynamic Questions per Form/Registration)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.registration_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  form_id UUID REFERENCES public.registration_forms(id) ON DELETE SET NULL,
  question_key TEXT NOT NULL,
  question_label TEXT NOT NULL,
  answer_value TEXT,
  answer_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_registration_responses_booking_key
  ON public.registration_responses(booking_id, question_key);
CREATE INDEX IF NOT EXISTS idx_registration_responses_booking_id
  ON public.registration_responses(booking_id);

-- -------------------------------------------------------------------------
-- 6. REGISTRATION NOTES (Chronological Admin Notes & Clarifications)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.registration_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  admin_username TEXT NOT NULL,
  admin_role TEXT NOT NULL DEFAULT 'organizer',
  note_type TEXT NOT NULL DEFAULT 'INTERNAL_NOTE' CHECK (note_type IN ('INTERNAL_NOTE', 'CLARIFICATION_REQUEST', 'VERIFICATION', 'REJECTION')),
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_registration_notes_booking_id
  ON public.registration_notes(booking_id, created_at DESC);

-- -------------------------------------------------------------------------
-- 7. EXTEND PAYMENTS & PASSES
-- -------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.payments
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION'
    CHECK (verification_status IN ('PENDING_VERIFICATION', 'VERIFIED', 'REJECTED')),
  ADD COLUMN IF NOT EXISTS verified_by TEXT,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS upi_reference TEXT,
  ADD COLUMN IF NOT EXISTS screenshot_url TEXT;

ALTER TABLE IF EXISTS public.passes
  ADD COLUMN IF NOT EXISTS regenerated_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_generated_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS qr_payload TEXT;

-- -------------------------------------------------------------------------
-- 8. EMAIL TEMPLATES (Customizable per Event or Global Default)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.email_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID REFERENCES public.events(id) ON DELETE CASCADE,
  template_key TEXT NOT NULL DEFAULT 'TICKET_CONFIRMED'
    CHECK (template_key IN ('TICKET_CONFIRMED', 'PAYMENT_REJECTED', 'CLARIFICATION_REQUEST', 'CUSTOM')),
  name TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_text TEXT NOT NULL,
  body_html TEXT,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_templates_event ON public.email_templates(event_id);
CREATE INDEX IF NOT EXISTS idx_email_templates_key ON public.email_templates(template_key);

-- Seed default Ticket Confirmed template from spec
INSERT INTO public.email_templates (event_id, template_key, name, subject, body_text, is_default, is_active)
SELECT
  NULL,
  'TICKET_CONFIRMED',
  'Default Ticket Confirmation',
  'Your Registration is Confirmed – {{event_name}}',
  E'Hello {{attendee_name}},\n\nYour payment has been successfully verified!\n\nYour registration for {{event_name}} is confirmed.\n\nYour digital event ticket is attached to this email.\n\nRegistration ID: {{registration_id}}\nTicket ID: {{ticket_id}}\nPass Category: {{pass_category}}\nEvent Date: {{event_date}}\nVenue: {{event_venue}}\n\nPlease carry your digital ticket for entry verification.\n\nRegards,\nAWS Student Builder Group – LJIET',
  TRUE,
  TRUE
WHERE NOT EXISTS (
  SELECT 1 FROM public.email_templates WHERE event_id IS NULL AND template_key = 'TICKET_CONFIRMED' AND is_default = TRUE
);

-- Seed default Payment Rejected template
INSERT INTO public.email_templates (event_id, template_key, name, subject, body_text, is_default, is_active)
SELECT
  NULL,
  'PAYMENT_REJECTED',
  'Default Payment Rejected Notice',
  'Registration Payment Update – {{event_name}}',
  E'Hello {{attendee_name}},\n\nWe reviewed your registration ({{registration_id}}) for {{event_name}}, and we could not verify your payment reference ({{upi_transaction_id}}).\n\nReason: {{rejection_reason}}\n\nIf you believe this is an error, please reply to this email with your payment receipt.\n\nRegards,\nAWS Student Builder Group – LJIET',
  TRUE,
  TRUE
WHERE NOT EXISTS (
  SELECT 1 FROM public.email_templates WHERE event_id IS NULL AND template_key = 'PAYMENT_REJECTED' AND is_default = TRUE
);

-- Seed default Clarification Request template
INSERT INTO public.email_templates (event_id, template_key, name, subject, body_text, is_default, is_active)
SELECT
  NULL,
  'CLARIFICATION_REQUEST',
  'Default Payment Clarification Request',
  'Action Required: Payment Clarification – {{event_name}}',
  E'Hello {{attendee_name}},\n\nWe need a quick clarification regarding your payment for {{event_name}} (Registration ID: {{registration_id}}).\n\nNote from Organizers:\n{{clarification_note}}\n\nPlease reply with your updated UPI transaction reference or screenshot so we can confirm your ticket.\n\nRegards,\nAWS Student Builder Group – LJIET',
  TRUE,
  TRUE
WHERE NOT EXISTS (
  SELECT 1 FROM public.email_templates WHERE event_id IS NULL AND template_key = 'CLARIFICATION_REQUEST' AND is_default = TRUE
);

-- -------------------------------------------------------------------------
-- 9. BULK BATCHES & IDEMPOTENT EMAIL JOBS
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bulk_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_type TEXT NOT NULL CHECK (batch_type IN ('BULK_VERIFY_SEND', 'BULK_REJECT', 'BULK_SEND_TICKETS', 'BULK_RETRY_FAILED')),
  event_id UUID REFERENCES public.events(id) ON DELETE SET NULL,
  admin_username TEXT NOT NULL,
  total_selected INTEGER NOT NULL DEFAULT 0,
  verified_count INTEGER NOT NULL DEFAULT 0,
  rejected_count INTEGER NOT NULL DEFAULT 0,
  tickets_generated_count INTEGER NOT NULL DEFAULT 0,
  emails_sent_count INTEGER NOT NULL DEFAULT 0,
  emails_failed_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PROCESSING' CHECK (status IN ('PROCESSING', 'COMPLETED', 'PARTIAL', 'FAILED')),
  summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.email_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID REFERENCES public.bulk_batches(id) ON DELETE SET NULL,
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  pass_id UUID REFERENCES public.passes(id) ON DELETE SET NULL,
  event_id UUID REFERENCES public.events(id) ON DELETE SET NULL,
  template_id UUID REFERENCES public.email_templates(id) ON DELETE SET NULL,
  recipient_email TEXT NOT NULL,
  idempotency_key TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'PROCESSING', 'SENT', 'DELIVERED', 'FAILED', 'CANCELLED')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_retry_at TIMESTAMPTZ,
  last_attempt_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  provider_message_id TEXT,
  provider_response JSONB,
  last_error TEXT,
  triggered_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_jobs_booking_id ON public.email_jobs(booking_id);
CREATE INDEX IF NOT EXISTS idx_email_jobs_status ON public.email_jobs(status);
CREATE INDEX IF NOT EXISTS idx_email_jobs_batch_id ON public.email_jobs(batch_id);
CREATE INDEX IF NOT EXISTS idx_email_jobs_next_retry ON public.email_jobs(next_retry_at) WHERE status = 'FAILED';

-- -------------------------------------------------------------------------
-- 10. EXTEND EMAIL LOGS
-- -------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.email_logs
  DROP CONSTRAINT IF EXISTS email_logs_status_check;

ALTER TABLE IF EXISTS public.email_logs
  ADD CONSTRAINT email_logs_status_check
  CHECK (status IN ('SENT', 'DELIVERED', 'FAILED', 'TEST', 'BOUNCED'));

ALTER TABLE IF EXISTS public.email_logs
  ADD COLUMN IF NOT EXISTS event_id UUID REFERENCES public.events(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS pass_id UUID REFERENCES public.passes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS email_job_id UUID REFERENCES public.email_jobs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS provider_message_id TEXT,
  ADD COLUMN IF NOT EXISTS provider_response JSONB,
  ADD COLUMN IF NOT EXISTS delivery_status TEXT DEFAULT 'ACCEPTED'
    CHECK (delivery_status IN ('ACCEPTED', 'DELIVERED', 'BOUNCED', 'FAILED')),
  ADD COLUMN IF NOT EXISTS attempt_number INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_email_logs_booking_id ON public.email_logs(booking_id);
CREATE INDEX IF NOT EXISTS idx_email_logs_status ON public.email_logs(status);
CREATE INDEX IF NOT EXISTS idx_email_logs_provider_msg ON public.email_logs(provider_message_id) WHERE provider_message_id IS NOT NULL;

-- -------------------------------------------------------------------------
-- 11. SYNC LOGS (Google Forms Sync Audit)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sync_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id UUID REFERENCES public.registration_forms(id) ON DELETE CASCADE,
  event_id UUID REFERENCES public.events(id) ON DELETE SET NULL,
  sync_type TEXT NOT NULL CHECK (sync_type IN ('WEBHOOK', 'MANUAL_SYNC', 'POLL')),
  status TEXT NOT NULL CHECK (status IN ('SUCCESS', 'PARTIAL', 'FAILED')),
  records_received INTEGER NOT NULL DEFAULT 0,
  records_inserted INTEGER NOT NULL DEFAULT 0,
  records_skipped_duplicate INTEGER NOT NULL DEFAULT 0,
  records_failed INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  request_id TEXT,
  triggered_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_logs_form_id ON public.sync_logs(form_id, created_at DESC);

-- -------------------------------------------------------------------------
-- 12. EXTEND AUDIT LOGS & APP SETTINGS
-- -------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.audit_logs
  ADD COLUMN IF NOT EXISTS admin_username TEXT,
  ADD COLUMN IF NOT EXISTS admin_role TEXT,
  ADD COLUMN IF NOT EXISTS event_id UUID REFERENCES public.events(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS before_state JSONB,
  ADD COLUMN IF NOT EXISTS after_state JSONB;

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_event_id ON public.audit_logs(event_id);

CREATE TABLE IF NOT EXISTS public.app_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT UNIQUE NOT NULL,
  value_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.app_settings (key, value_json, updated_by)
VALUES
  ('csv_import_limits', '{"maxFileSizeMb": 10, "maxRowsPerImport": 5000, "blockDuplicateFileHash": true}'::jsonb, 'system'),
  ('email_retry_policy', '{"maxAttempts": 5, "baseBackoffSeconds": 60, "bulkConcurrency": 3}'::jsonb, 'system'),
  ('google_forms_settings', '{"rateLimitPerMinute": 120, "autoAcknowledgeWebhook": true}'::jsonb, 'system')
ON CONFLICT (key) DO NOTHING;

-- -------------------------------------------------------------------------
-- 13. TRANSACTIONAL VERIFICATION + TICKET GENERATION RPC
-- Ensures payment verification + single ticket creation are atomic
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_payment_and_issue_ticket(
  p_booking_id UUID,
  p_admin_id UUID DEFAULT NULL,
  p_admin_username TEXT DEFAULT 'admin',
  p_pass_code TEXT DEFAULT NULL,
  p_qr_token TEXT DEFAULT NULL,
  p_event_title TEXT DEFAULT NULL,
  p_pass_type_name TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_booking RECORD;
  v_pass RECORD;
  v_now TIMESTAMPTZ := NOW();
  v_pass_code TEXT;
  v_qr_token TEXT;
  v_ticket_created BOOLEAN := FALSE;
BEGIN
  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Registration not found.');
  END IF;

  IF v_booking.payment_status = 'REJECTED' THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Cannot verify a rejected registration directly without reopening it.');
  END IF;

  -- Update booking payment verification status
  UPDATE public.bookings
  SET
    payment_status = 'VERIFIED',
    status = 'CONFIRMED',
    verified_by = COALESCE(v_booking.verified_by, p_admin_id),
    verified_by_name = COALESCE(v_booking.verified_by_name, p_admin_username),
    verified_at = COALESCE(v_booking.verified_at, v_now),
    updated_at = v_now
  WHERE id = p_booking_id;

  -- Update or create payment record
  IF EXISTS (SELECT 1 FROM public.payments WHERE booking_id = p_booking_id) THEN
    UPDATE public.payments
    SET
      verification_status = 'VERIFIED',
      status = 'SUCCESS',
      verified_by = COALESCE(verified_by, p_admin_username),
      verified_at = COALESCE(verified_at, v_now),
      updated_at = v_now
    WHERE id = (
      SELECT id FROM public.payments WHERE booking_id = p_booking_id ORDER BY created_at DESC LIMIT 1
    );
  ELSE
    INSERT INTO public.payments (
      booking_id, provider, provider_order_id, provider_payment_id,
      amount, currency, status, verification_status, verified_by, verified_at,
      upi_reference, screenshot_url, raw_payload
    ) VALUES (
      p_booking_id,
      CASE WHEN v_booking.upi_transaction_id IS NOT NULL THEN 'upi_manual' ELSE 'manual_admin' END,
      'MANUAL_' || REPLACE(p_booking_id::text, '-', ''),
      COALESCE(v_booking.upi_transaction_id, 'VERIFIED_' || UPPER(SUBSTRING(REPLACE(p_booking_id::text, '-', ''), 1, 8))),
      COALESCE(v_booking.amount, 0),
      COALESCE(v_booking.currency, 'INR'),
      'SUCCESS',
      'VERIFIED',
      p_admin_username,
      v_now,
      v_booking.upi_transaction_id,
      v_booking.payment_screenshot_url,
      jsonb_build_object('verified_by', p_admin_username, 'verified_at', v_now)
    );
  END IF;

  -- Ensure unique ticket (prevent duplicate ticket generation!)
  SELECT * INTO v_pass
  FROM public.passes
  WHERE booking_id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    v_pass_code := COALESCE(p_pass_code, 'AWS26-' || UPPER(SUBSTRING(encode(gen_random_bytes(4), 'hex'), 1, 6)));
    v_qr_token := COALESCE(p_qr_token, encode(gen_random_bytes(32), 'hex'));

    INSERT INTO public.passes (
      booking_id, event_id, event_title, pass_code, qr_token,
      attendee_name, enrollment_id, pass_type_name, status, entry_status,
      qr_payload, last_generated_at
    ) VALUES (
      p_booking_id,
      v_booking.event_id,
      COALESCE(p_event_title, 'AWS Student Builder Group'),
      v_pass_code,
      v_qr_token,
      v_booking.full_name,
      v_booking.enrollment_id,
      COALESCE(p_pass_type_name, v_booking.pass_category, 'Builder Pass'),
      'ACTIVE',
      'NOT_ENTERED',
      v_qr_token,
      v_now
    )
    RETURNING * INTO v_pass;

    v_ticket_created := TRUE;
  ELSE
    -- Re-activate if previously revoked/cancelled, never change pass_code or qr_token
    IF v_pass.status IN ('CANCELLED', 'REVOKED') THEN
      UPDATE public.passes
      SET status = 'ACTIVE', updated_at = v_now
      WHERE id = v_pass.id
      RETURNING * INTO v_pass;
    END IF;
  END IF;

  UPDATE public.bookings
  SET ticket_status = 'GENERATED', updated_at = v_now
  WHERE id = p_booking_id;

  RETURN jsonb_build_object(
    'success', TRUE,
    'ticket_created', v_ticket_created,
    'booking_id', p_booking_id,
    'pass_id', v_pass.id,
    'pass_code', v_pass.pass_code,
    'qr_token', v_pass.qr_token,
    'verified_at', COALESCE(v_booking.verified_at, v_now)
  );
END;
$$;

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
