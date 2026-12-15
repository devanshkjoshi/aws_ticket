-- =========================================================================
-- AWS Student Builder Group (LJIET Chapter) — Portal, Tracks & Custom Fields
-- =========================================================================

-- 1. Events: configurable form fields (food option, gender, custom fields, tracks, extra info)
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS has_food_option BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS food_options_json JSONB NOT NULL DEFAULT '["Regular", "Jain"]'::jsonb,
  ADD COLUMN IF NOT EXISTS collect_gender BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS custom_fields_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS extra_info TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS tracks_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS contact_email TEXT NOT NULL DEFAULT 'aws.sbg.ljiet@gmail.com',
  ADD COLUMN IF NOT EXISTS contact_phone TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS contact_instagram TEXT NOT NULL DEFAULT '@aws_sbg_ljiet';

-- Set sensible defaults on seeded events (enable food option on full-day Cloud Ignite & GenAI events)
UPDATE public.events
SET has_food_option = true,
    food_options_json = '["Regular", "Jain"]'::jsonb,
    tracks_json = '[
      {"name":"Serverless & Compute","badge":"Core Track","description":"AWS Lambda, API Gateway & EventBridge patterns"},
      {"name":"GenAI & Bedrock","badge":"AI Track","description":"Amazon Bedrock, RAG & Knowledge Bases"},
      {"name":"Cloud Architecture","badge":"Ops Track","description":"VPC, IAM, ECS & Well-Architected Framework"}
    ]'::jsonb
WHERE slug IN ('cloud-ignite-2026', 'genai-bedrock-gameday-2026')
  AND (tracks_json = '[]'::jsonb OR tracks_json IS NULL);

UPDATE public.events
SET tracks_json = '[
      {"name":"Workshop Track","badge":"Hands-On Lab","description":"Interactive AWS console & CLI walkthrough"}
    ]'::jsonb
WHERE (tracks_json = '[]'::jsonb OR tracks_json IS NULL);

-- 2. Bookings: optional user_id (Supabase Auth), optional food_option, custom_answers_json, selected_track
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS custom_answers_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS selected_track TEXT DEFAULT '';

ALTER TABLE public.bookings
  ALTER COLUMN food_option DROP NOT NULL,
  ALTER COLUMN food_option DROP DEFAULT;

CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON public.bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_email_lower ON public.bookings(LOWER(email));

-- 3. Attendee Profiles table (User Account Portal)
CREATE TABLE IF NOT EXISTS public.attendee_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  enrollment_id TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  mobile_number TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  default_gender TEXT NOT NULL DEFAULT 'Male',
  default_food_option TEXT NOT NULL DEFAULT 'Regular',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attendee_profiles_user_id ON public.attendee_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_attendee_profiles_email ON public.attendee_profiles(LOWER(email));

ALTER TABLE public.attendee_profiles ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'attendee_profiles' AND policyname = 'Users read own attendee profile'
  ) THEN
    CREATE POLICY "Users read own attendee profile"
      ON public.attendee_profiles FOR SELECT
      USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'attendee_profiles' AND policyname = 'Users insert own attendee profile'
  ) THEN
    CREATE POLICY "Users insert own attendee profile"
      ON public.attendee_profiles FOR INSERT
      WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'attendee_profiles' AND policyname = 'Users update own attendee profile'
  ) THEN
    CREATE POLICY "Users update own attendee profile"
      ON public.attendee_profiles FOR UPDATE
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- 4. Strict event-wise verify_and_mark_entry RPC (rejects wrong event or unassigned pass when gate event is specified)
CREATE OR REPLACE FUNCTION public.verify_and_mark_entry(
  p_qr_token TEXT,
  p_scanned_by UUID DEFAULT NULL,
  p_event_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
AS $function$
DECLARE
  v_pass RECORD;
BEGIN
  SELECT * INTO v_pass
  FROM passes
  WHERE qr_token = p_qr_token
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO entry_logs (qr_token_scanned, scan_result, scanned_by, scanner_note, event_id)
    VALUES (p_qr_token, 'INVALID', p_scanned_by, 'Token not found', p_event_id);

    RETURN jsonb_build_object(
      'status', 'INVALID',
      'message', 'This pass could not be verified. Invalid QR code.'
    );
  END IF;

  IF p_event_id IS NOT NULL AND (v_pass.event_id IS NULL OR v_pass.event_id != p_event_id) THEN
    INSERT INTO entry_logs (pass_id, qr_token_scanned, scan_result, scanned_by, scanner_note, event_id)
    VALUES (v_pass.id, p_qr_token, 'INVALID', p_scanned_by, 'Wrong event pass scanned', p_event_id);

    RETURN jsonb_build_object(
      'status', 'INVALID',
      'message', 'Wrong event! This pass belongs to "' || COALESCE(v_pass.event_title, 'another event') || '", not the selected gate event.',
      'attendee_name', v_pass.attendee_name,
      'enrollment_id', v_pass.enrollment_id,
      'pass_code', v_pass.pass_code,
      'pass_type', v_pass.pass_type_name,
      'event_title', v_pass.event_title
    );
  END IF;

  IF v_pass.entry_status = 'ENTERED' OR v_pass.status = 'USED' THEN
    INSERT INTO entry_logs (pass_id, qr_token_scanned, scan_result, scanned_by, scanner_note, event_id)
    VALUES (v_pass.id, p_qr_token, 'ALREADY_USED', p_scanned_by, 'Duplicate scan attempt', COALESCE(p_event_id, v_pass.event_id));

    RETURN jsonb_build_object(
      'status', 'ALREADY_USED',
      'message', 'Pass has already been used for entry.',
      'attendee_name', v_pass.attendee_name,
      'enrollment_id', v_pass.enrollment_id,
      'pass_code', v_pass.pass_code,
      'pass_type', v_pass.pass_type_name,
      'event_title', v_pass.event_title,
      'entered_at', v_pass.entered_at
    );
  END IF;

  IF v_pass.status != 'ACTIVE' THEN
    INSERT INTO entry_logs (pass_id, qr_token_scanned, scan_result, scanned_by, scanner_note, event_id)
    VALUES (v_pass.id, p_qr_token, 'INVALID', p_scanned_by, 'Pass status is ' || v_pass.status, COALESCE(p_event_id, v_pass.event_id));

    RETURN jsonb_build_object(
      'status', 'INVALID',
      'message', 'Pass is no longer active (Status: ' || v_pass.status || ').',
      'event_title', v_pass.event_title
    );
  END IF;

  UPDATE passes
  SET entry_status = 'ENTERED',
      status = 'USED',
      entered_at = NOW(),
      entry_scanned_by = p_scanned_by,
      updated_at = NOW()
  WHERE id = v_pass.id;

  INSERT INTO entry_logs (pass_id, qr_token_scanned, scan_result, scanned_by, event_id)
  VALUES (v_pass.id, p_qr_token, 'SUCCESS', p_scanned_by, COALESCE(p_event_id, v_pass.event_id));

  RETURN jsonb_build_object(
    'status', 'SUCCESS',
    'message', 'Valid Pass. Entry Allowed.',
    'attendee_name', v_pass.attendee_name,
    'enrollment_id', v_pass.enrollment_id,
    'pass_code', v_pass.pass_code,
    'pass_type', v_pass.pass_type_name,
    'event_title', v_pass.event_title,
    'entered_at', NOW()
  );
END;
$function$;

NOTIFY pgrst, 'reload schema';
