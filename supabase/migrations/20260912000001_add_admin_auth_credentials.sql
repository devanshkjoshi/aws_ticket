-- ============================================================
-- THE CELESTIA PARTY — Admin & Scanner Database Credentials
-- Migration: 20260912000001_add_admin_auth_credentials.sql
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Add username, password_hash, and updated_at to admin_users
ALTER TABLE IF EXISTS admin_users 
  ADD COLUMN IF NOT EXISTS username TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 2. Create case-insensitive indexes for instant lookups
CREATE INDEX IF NOT EXISTS idx_admin_users_lower_username ON admin_users (LOWER(username));
CREATE INDEX IF NOT EXISTS idx_admin_users_lower_email ON admin_users (LOWER(email));

-- 3. Seed / Update Primary Organizer (Devansh / admin)
INSERT INTO admin_users (name, username, email, role, password_hash, is_active)
VALUES (
  'Devansh Joshi (Lead Organizer)',
  'admin',
  'admin@celestia.party',
  'organizer',
  crypt('celestia2026', gen_salt('bf')),
  TRUE
)
ON CONFLICT (email) DO UPDATE 
SET 
  username = COALESCE(admin_users.username, 'admin'),
  password_hash = crypt('celestia2026', gen_salt('bf')),
  role = 'organizer',
  is_active = TRUE,
  updated_at = NOW();

-- 4. Seed / Update Co-Organizer (Organizer 2)
INSERT INTO admin_users (name, username, email, role, password_hash, is_active)
VALUES (
  'Co-Organizer',
  'organizer2',
  'organizer2@celestia.party',
  'organizer',
  crypt('celestia2026', gen_salt('bf')),
  TRUE
)
ON CONFLICT (email) DO UPDATE 
SET 
  username = COALESCE(admin_users.username, 'organizer2'),
  password_hash = crypt('celestia2026', gen_salt('bf')),
  role = 'organizer',
  is_active = TRUE,
  updated_at = NOW();

-- 5. Seed / Update Gate Scanner (Management Team)
INSERT INTO admin_users (name, username, email, role, password_hash, is_active)
VALUES (
  'Gate Management Team',
  'scanner',
  'scanner@celestia.party',
  'scanner',
  crypt('gate2026', gen_salt('bf')),
  TRUE
)
ON CONFLICT (email) DO UPDATE 
SET 
  username = COALESCE(admin_users.username, 'scanner'),
  password_hash = crypt('gate2026', gen_salt('bf')),
  role = 'scanner',
  is_active = TRUE,
  updated_at = NOW();
