-- ============================================================
-- AWS STUDENT BUILDER GROUP (LJIET) — Multi-Event Platform Schema
-- Migration: 20261209000000_multi_event_aws_platform.sql
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. EVENTS TABLE (Single-Organizer Multi-Event Catalog)
CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'AWS Event',
  description TEXT NOT NULL DEFAULT '',
  tagline TEXT NOT NULL DEFAULT 'TALKS · AWS CERTIFICATION · HANDS-ON LABS · RUN BY STUDENTS',
  eyebrow TEXT NOT NULL DEFAULT 'AWS STUDENT BUILDER GROUP · LJIET',
  event_date DATE NOT NULL DEFAULT '2026-12-20',
  event_time TEXT NOT NULL DEFAULT '9:00 AM Onwards',
  venue_name TEXT NOT NULL DEFAULT 'LJIET Auditorium',
  venue_location TEXT NOT NULL DEFAULT 'Ahmedabad',
  venue_map_url TEXT DEFAULT 'https://maps.google.com',
  banner_image_url TEXT DEFAULT '/assets/aws-banner.svg',
  sales_start_at TIMESTAMPTZ NOT NULL DEFAULT '2026-11-01 00:00:00+05:30',
  sales_end_at TIMESTAMPTZ NOT NULL DEFAULT '2026-12-31 23:59:59+05:30',
  is_sales_active BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  total_capacity INTEGER NOT NULL DEFAULT 250,
  schedule_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  faqs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  inclusions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_slug ON events(slug);
CREATE INDEX IF NOT EXISTS idx_events_status ON events(status);
CREATE INDEX IF NOT EXISTS idx_events_date ON events(event_date);

-- 2. Extend event_settings with organizer contact columns if missing
ALTER TABLE IF EXISTS event_settings
  ADD COLUMN IF NOT EXISTS banner_image_url TEXT DEFAULT '/assets/aws-banner.svg',
  ADD COLUMN IF NOT EXISTS contact_email TEXT DEFAULT 'aws.sbg.ljiet@gmail.com',
  ADD COLUMN IF NOT EXISTS contact_phone TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS contact_instagram TEXT DEFAULT '@aws_sbg_ljiet',
  ADD COLUMN IF NOT EXISTS schedule_json JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS faqs_json JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS inclusions_json JSONB DEFAULT '[]'::jsonb;

-- 3. PASS TYPES scoped per event (supports Free & Paid + Early Bird per tier)
ALTER TABLE IF EXISTS pass_types
  ADD COLUMN IF NOT EXISTS event_id UUID REFERENCES events(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS early_bird_price INTEGER,
  ADD COLUMN IF NOT EXISTS early_bird_slots INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS early_bird_claimed INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS early_bird_deadline TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_pass_types_event ON pass_types(event_id);

-- 4. BOOKINGS scoped per event (same student can register for multiple events)
ALTER TABLE IF EXISTS bookings
  ADD COLUMN IF NOT EXISTS event_id UUID REFERENCES events(id) ON DELETE RESTRICT;

ALTER TABLE IF EXISTS bookings DROP CONSTRAINT IF EXISTS bookings_enrollment_id_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_event_enrollment_confirmed
  ON bookings(event_id, enrollment_id)
  WHERE status = 'CONFIRMED' AND event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_bookings_event ON bookings(event_id);

-- 5. PASSES & ENTRY LOGS scoped per event
ALTER TABLE IF EXISTS passes
  ADD COLUMN IF NOT EXISTS event_id UUID REFERENCES events(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS event_title TEXT;

CREATE INDEX IF NOT EXISTS idx_passes_event ON passes(event_id);

ALTER TABLE IF EXISTS entry_logs
  ADD COLUMN IF NOT EXISTS event_id UUID REFERENCES events(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_entry_logs_event ON entry_logs(event_id);

-- 6. Event-Aware Atomic Stored Procedure: verify_and_mark_entry
CREATE OR REPLACE FUNCTION verify_and_mark_entry(
  p_qr_token TEXT,
  p_scanned_by UUID DEFAULT NULL,
  p_event_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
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

  IF p_event_id IS NOT NULL AND v_pass.event_id IS NOT NULL AND v_pass.event_id != p_event_id THEN
    INSERT INTO entry_logs (pass_id, qr_token_scanned, scan_result, scanned_by, scanner_note, event_id)
    VALUES (v_pass.id, p_qr_token, 'INVALID', p_scanned_by, 'Wrong event pass scanned', p_event_id);

    RETURN jsonb_build_object(
      'status', 'INVALID',
      'message', 'Wrong event! This pass belongs to ' || COALESCE(v_pass.event_title, 'another event') || '.'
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
      'message', 'Pass is no longer active (Status: ' || v_pass.status || ').'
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
$$;

-- 7. Seed 4 AWS Student Builder Group Events + Pass Tiers (idempotent)
INSERT INTO events (
  slug, title, subtitle, category, description,
  event_date, event_time, venue_name, venue_location,
  sales_start_at, sales_end_at, is_sales_active, status, is_featured, total_capacity,
  schedule_json, inclusions_json, faqs_json
)
VALUES
(
  'cloud-ignite-2026',
  'Cloud Ignite — AWS Architecture Summit',
  'Flagship LJIET AWS Student Builder Group Keynote & Hands-On Cloud Expo',
  'Cloud Ignite',
  'Learn AWS Well-Architected best practices, EC2 & VPC fundamentals, and cloud career pathways directly from AWS Community Heroes and industry architects.',
  '2026-12-20',
  '9:00 AM Onwards',
  'LJIET Auditorium',
  'Ahmedabad',
  '2026-11-01 00:00:00+05:30',
  '2026-12-20 09:00:00+05:30',
  TRUE,
  'PUBLISHED',
  TRUE,
  300,
  '[
    {"time":"09:00 AM","title":"AWS Builder Check-In & Expo","desc":"Badge pickup, LJIET chapter welcome & AWS Community booths.","track":"Cloud Ignite","awsService":"AWS Community"},
    {"time":"10:00 AM","title":"Keynote: Architecting Resilient Cloud Apps","desc":"High-availability patterns using Amazon EC2, ALB, Auto Scaling & CloudFront.","track":"Cloud Ignite","awsService":"Amazon EC2 · CloudFront"},
    {"time":"11:45 AM","title":"Building Production APIs on AWS","desc":"Live architecture walkthrough with Amazon API Gateway, Lambda & DynamoDB.","track":"Cloud Ignite","awsService":"AWS Lambda · DynamoDB"}
  ]'::jsonb,
  '[
    {"title":"AWS Keynotes","subtitle":"Cloud & Careers","icon":"Cloud"},
    {"title":"Architecture Labs","subtitle":"EC2 & Serverless","icon":"Terminal"},
    {"title":"Swag & Stickers","subtitle":"AWS Builder Kit","icon":"Cpu"},
    {"title":"Lunch & Snacks","subtitle":"Included","icon":"Utensils"}
  ]'::jsonb,
  '[
    {"q":"Who can join Cloud Ignite?","a":"All students, developers, and cloud learners interested in Amazon Web Services."},
    {"q":"Do I need a laptop?","a":"Recommended for the hands-on architecture walkthroughs, though keynotes can be attended without one."}
  ]'::jsonb
),
(
  'netflix-n-build-2026',
  'Netflix N Build — Serverless Streaming on AWS',
  'Build scalable media & event-driven apps with AWS Lambda, S3 & CloudFront',
  'Netflix N Build',
  'Hands-on buildathon where you architect and deploy a cloud-native media streaming backend powered by Amazon S3, CloudFront, AWS Lambda, and DynamoDB.',
  '2026-12-27',
  '10:00 AM Onwards',
  'LJIET Innovation Lab 302',
  'Ahmedabad',
  '2026-11-01 00:00:00+05:30',
  '2026-12-27 10:00:00+05:30',
  TRUE,
  'PUBLISHED',
  FALSE,
  150,
  '[
    {"time":"10:00 AM","title":"Media Storage & CDN Deep Dive","desc":"Design global content delivery with Amazon S3 and Amazon CloudFront.","track":"Netflix N Build","awsService":"Amazon S3 · CloudFront"},
    {"time":"11:30 AM","title":"Serverless Video Metadata Pipeline","desc":"Trigger AWS Lambda functions via S3 Events and EventBridge.","track":"Netflix N Build","awsService":"AWS Lambda · EventBridge"}
  ]'::jsonb,
  '[
    {"title":"Guided Build","subtitle":"S3 + CloudFront","icon":"Terminal"},
    {"title":"AWS Sandbox","subtitle":"No card needed","icon":"Cloud"},
    {"title":"Certificate","subtitle":"Completion badge","icon":"Cpu"},
    {"title":"Refreshments","subtitle":"Snacks included","icon":"Utensils"}
  ]'::jsonb,
  '[
    {"q":"Is prior AWS experience required?","a":"Basic programming knowledge helps, and our student mentors will guide you step-by-step."}
  ]'::jsonb
),
(
  'aws-certification-jam-2026',
  'AWS Certification Roadmap & Study Jam',
  'Free guided path to AWS Certified Cloud Practitioner & Solutions Architect',
  'AWS Certification',
  'Interactive prep clinic covering AWS exam blueprints, IAM/billing scenarios, mock practice quizzes, and study strategies led by certified LJIET builders.',
  '2027-01-10',
  '2:00 PM Onwards',
  'LJIET Seminar Hall B',
  'Ahmedabad',
  '2026-11-01 00:00:00+05:30',
  '2027-01-10 14:00:00+05:30',
  TRUE,
  'PUBLISHED',
  FALSE,
  200,
  '[
    {"time":"02:00 PM","title":"CLF-C02 & SAA-C03 Blueprint Breakdown","desc":"Weightage, core AWS services, and exam-day tips.","track":"AWS Certification","awsService":"AWS Training & Certification"},
    {"time":"03:15 PM","title":"Live Practice Quiz & Q&A","desc":"Solve real scenario questions on IAM, VPC, S3 & pricing models.","track":"AWS Certification","awsService":"AWS IAM · VPC · S3"}
  ]'::jsonb,
  '[
    {"title":"Exam Roadmap","subtitle":"CLF-C02 & SAA-C03","icon":"Cloud"},
    {"title":"Mock Quiz","subtitle":"Live walkthrough","icon":"Terminal"},
    {"title":"Study Kit","subtitle":"Cheat sheets","icon":"Cpu"},
    {"title":"Free RSVP","subtitle":"Zero fee","icon":"Utensils"}
  ]'::jsonb,
  '[
    {"q":"Is this session really free?","a":"Yes! Register to get your free QR pass so we can reserve your seat."}
  ]'::jsonb
),
(
  'genai-bedrock-gameday-2026',
  'GenAI on Amazon Bedrock & AWS GameDay',
  'Build RAG agents on Amazon Bedrock and compete in a live AWS GameDay challenge',
  'GenAI & Serverless',
  'Full-day practical track combining Generative AI workflows on Amazon Bedrock with an action-packed AWS GameDay troubleshooting competition.',
  '2027-01-24',
  '9:30 AM Onwards',
  'LJIET Main Auditorium',
  'Ahmedabad',
  '2026-11-01 00:00:00+05:30',
  '2027-01-24 09:30:00+05:30',
  TRUE,
  'PUBLISHED',
  FALSE,
  120,
  '[
    {"time":"09:30 AM","title":"Generative AI with Amazon Bedrock","desc":"Build RAG pipelines and Knowledge Bases on Amazon Bedrock.","track":"GenAI & Serverless","awsService":"Amazon Bedrock · OpenSearch"},
    {"time":"01:30 PM","title":"AWS GameDay Team Challenge","desc":"Diagnose live AWS outages and scale workloads under pressure.","track":"GenAI & Serverless","awsService":"AWS GameDay · CloudWatch"}
  ]'::jsonb,
  '[
    {"title":"Bedrock Lab","subtitle":"GenAI & RAG","icon":"Cpu"},
    {"title":"AWS GameDay","subtitle":"Live challenge","icon":"Terminal"},
    {"title":"Team Prizes","subtitle":"AWS Swag","icon":"Cloud"},
    {"title":"Lunch Included","subtitle":"Full day meal","icon":"Utensils"}
  ]'::jsonb,
  '[
    {"q":"Do I need an AWS billing account for GameDay?","a":"No! Sandbox AWS accounts are provided for all registered teams."}
  ]'::jsonb
)
ON CONFLICT (slug) DO NOTHING;

-- Seed Pass Types for each of the 4 events (only if no pass_types exist for that event yet)
INSERT INTO pass_types (event_id, name, price, description, capacity, sold_count, is_active, early_bird_price, early_bird_slots, early_bird_deadline)
SELECT id, 'Builder Pass', 399, 'Access to Cloud Ignite keynotes, architecture labs, lunch & AWS swag.', 300, 0, TRUE, 249, 100, '2026-12-16 23:59:59+05:30'
FROM events WHERE slug = 'cloud-ignite-2026'
  AND NOT EXISTS (SELECT 1 FROM pass_types pt WHERE pt.event_id = events.id);

INSERT INTO pass_types (event_id, name, price, description, capacity, sold_count, is_active, early_bird_price, early_bird_slots, early_bird_deadline)
SELECT id, 'VIP Architect Pass', 699, 'Priority front-row seating, speaker networking & full AWS swag kit.', 50, 0, TRUE, NULL, 0, NULL
FROM events WHERE slug = 'cloud-ignite-2026'
  AND NOT EXISTS (SELECT 1 FROM pass_types pt WHERE pt.event_id = events.id AND pt.name = 'VIP Architect Pass');

INSERT INTO pass_types (event_id, name, price, description, capacity, sold_count, is_active, early_bird_price, early_bird_slots, early_bird_deadline)
SELECT id, 'Workshop Pass', 199, 'Hands-on Netflix N Build lab seat, AWS sandbox & refreshments.', 150, 0, TRUE, NULL, 0, NULL
FROM events WHERE slug = 'netflix-n-build-2026'
  AND NOT EXISTS (SELECT 1 FROM pass_types pt WHERE pt.event_id = events.id);

INSERT INTO pass_types (event_id, name, price, description, capacity, sold_count, is_active, early_bird_price, early_bird_slots, early_bird_deadline)
SELECT id, 'Free RSVP Pass', 0, 'Free community seat for AWS Certification Roadmap & Study Jam.', 200, 0, TRUE, NULL, 0, NULL
FROM events WHERE slug = 'aws-certification-jam-2026'
  AND NOT EXISTS (SELECT 1 FROM pass_types pt WHERE pt.event_id = events.id);

INSERT INTO pass_types (event_id, name, price, description, capacity, sold_count, is_active, early_bird_price, early_bird_slots, early_bird_deadline)
SELECT id, 'GenAI & GameDay Pass', 299, 'Full-day Amazon Bedrock workshop + AWS GameDay competition + lunch.', 120, 0, TRUE, 249, 40, '2027-01-15 23:59:59+05:30'
FROM events WHERE slug = 'genai-bedrock-gameday-2026'
  AND NOT EXISTS (SELECT 1 FROM pass_types pt WHERE pt.event_id = events.id);

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
