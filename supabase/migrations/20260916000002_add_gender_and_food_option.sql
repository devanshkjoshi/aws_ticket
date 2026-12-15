-- Migration: Add gender and food_option to bookings table
-- Created at: 2026-09-16

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS gender TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS food_option TEXT DEFAULT 'Regular';

-- Add index for queries filtering by food preference or gender
CREATE INDEX IF NOT EXISTS idx_bookings_gender ON bookings(gender);
CREATE INDEX IF NOT EXISTS idx_bookings_food_option ON bookings(food_option);

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
