-- ============================================================
-- Multi-Baileys WhatsApp Rotation Pool & Automated Ticket Logs
-- ============================================================

CREATE TABLE IF NOT EXISTS whatsapp_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label TEXT NOT NULL,
  phone_number TEXT,
  status TEXT NOT NULL DEFAULT 'DISCONNECTED',
  auth_state JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  rotation_order INTEGER NOT NULL DEFAULT 0,
  messages_sent_count INTEGER NOT NULL DEFAULT 0,
  last_sent_at TIMESTAMPTZ,
  last_qr TEXT,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_accounts_active ON whatsapp_accounts(is_active, rotation_order, created_at);

CREATE TABLE IF NOT EXISTS whatsapp_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auto_send_on_verify BOOLEAN NOT NULL DEFAULT TRUE,
  min_delay_ms INTEGER NOT NULL DEFAULT 2500,
  rotation_index INTEGER NOT NULL DEFAULT 0,
  worker_url TEXT,
  worker_secret TEXT,
  message_template TEXT NOT NULL DEFAULT E'Hello {{attendee_name}}! 🎉\n\nYour registration for *{{event_name}}* is *CONFIRMED*.\n\n🎟️ *Ticket ID:* {{ticket_id}}\n📋 *Reg ID:* {{registration_id}}\n📅 *Date:* {{event_date}}\n📍 *Venue:* {{event_venue}}\n\nYour PDF ticket with QR code is attached above. Please keep it ready at the gate.\n\n— AWS Student Builder Group, LJIET',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO whatsapp_settings (auto_send_on_verify, min_delay_ms, rotation_index)
SELECT TRUE, 2500, 0
WHERE NOT EXISTS (SELECT 1 FROM whatsapp_settings);

CREATE TABLE IF NOT EXISTS whatsapp_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  pass_id UUID REFERENCES passes(id) ON DELETE SET NULL,
  event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  account_id UUID REFERENCES whatsapp_accounts(id) ON DELETE SET NULL,
  sender_label TEXT,
  sender_phone TEXT,
  recipient_phone TEXT NOT NULL,
  ticket_code TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  message_id TEXT,
  error_message TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_created ON whatsapp_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_booking ON whatsapp_logs(booking_id);

ALTER TABLE IF EXISTS bookings
  ADD COLUMN IF NOT EXISTS whatsapp_status TEXT NOT NULL DEFAULT 'NOT_SENT';
