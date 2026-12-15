-- Composite & partial indexes to accelerate dashboard stats, registration filtering,
-- email idempotency checks, and gate entry scanning.

CREATE INDEX IF NOT EXISTS idx_bookings_created_at_desc
  ON public.bookings(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bookings_event_created_at
  ON public.bookings(event_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bookings_payment_created_at
  ON public.bookings(payment_status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bookings_email_created_at
  ON public.bookings(email_status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_email_jobs_status_updated
  ON public.email_jobs(status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_passes_event_status_entry
  ON public.passes(event_id, status, entry_status, entered_at DESC);

NOTIFY pgrst, 'reload schema';
