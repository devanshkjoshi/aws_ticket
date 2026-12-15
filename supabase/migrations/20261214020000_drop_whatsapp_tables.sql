-- Drop unused WhatsApp automation tables & column
DROP TABLE IF EXISTS whatsapp_logs CASCADE;
DROP TABLE IF EXISTS whatsapp_accounts CASCADE;
DROP TABLE IF EXISTS whatsapp_settings CASCADE;
ALTER TABLE IF EXISTS bookings DROP COLUMN IF EXISTS whatsapp_status;
