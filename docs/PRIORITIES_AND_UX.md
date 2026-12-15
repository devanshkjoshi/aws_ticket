# Prioritized Work List, UI/UX Suggestions & Event-Day Checklist

This document captures the remaining engineering priorities, simple UI/UX improvements, and operational guardrails for the AWS Student Builder Group Ticketing & QR Gate System before scaling or running a live event.

> **Deployment Note:** This repository remains configured for **Vercel + Supabase** on `main` (without AWS infrastructure changes). Keep `.env.local` and `.local-db.json` out of Git.

---

## 1. Prioritized Engineering Action List

### High Priority (Do Before Production / Live Event)

1. **Configure Production Environment Variables in Vercel**
   - `lib/admin/auth.ts` strictly requires `ADMIN_SESSION_SECRET` when `NODE_ENV === "production"` (no fallback secrets).
   - Ensure `NEXT_PUBLIC_APP_URL`, Supabase credentials, SMTP settings, and `ADMIN_USERNAME` / `ADMIN_PASSWORD` (or `admin_users` DB accounts) are configured in Vercel before deploying.

2. **Prevent Bulk Email Timeouts & SMTP Throttling**
   - `app/api/admin/bulk/route.ts` caps `selectAllEligible` at 500 rows and runs `executeBulkBatch` inside Next.js `after()` (with default concurrency `5`), generating QR/PDF passes with `sharp` and sending via SMTP.
   - On serverless hosts (like Vercel) or free Gmail SMTP accounts, large batches can hit execution limits or daily/rate limits.
   - **Action:** Keep UI batch sends to **25–50 attendees at a time** for now, or switch from Gmail SMTP to a dedicated transactional email provider (such as Amazon SES, Resend, or Brevo) for >100 attendees.

3. **Make Ticket & Coupon Counters Atomic in Supabase**
   - `app/api/payment/verify/route.ts` and `app/api/payment/webhook/route.ts` currently perform read-then-write increments for `sold_count` and `used_count`.
   - **Action:** Replace those read-then-write updates with atomic PostgreSQL RPC functions to avoid race conditions under concurrent checkouts.

4. **Add ESLint 9 Flat Configuration (`eslint.config.mjs`)**
   - `npm run lint` currently exits with code `2` because ESLint 9 expects `eslint.config.js` / `eslint.config.mjs` / `eslint.config.cjs`, which is not yet present in the repo.
   - **Action:** Add a minimal `eslint.config.mjs` compatible with Next.js 16 + TypeScript so CI and local linting pass cleanly.

---

### Medium Priority (Maintainability, Performance & Security Hardening)

5. **Consolidate Legacy Attendee & Payment Flows**
   - `app/api/admin/attendees/route.ts` (~1,221 lines) duplicates logic handled by `app/api/admin/registrations/route.ts` and `lib/services/registration-workflow.ts`.
   - `app/api/booking/create/route.ts`, `app/api/payment/verify/route.ts`, and `app/api/payment/webhook/route.ts` also contain inline PDF/pass/email logic that should delegate consistently to `lib/services/ticket-service.ts` and `lib/services/registration-workflow.ts`.

6. **Version-Control SQL Migrations & Regenerate `lib/database.types.ts`**
   - `lib/database.types.ts` currently types only 10 tables while the codebase queries ~22 tables via `createClient<any>`.
   - `/supabase/` is currently in `.gitignore`. Tracking clean schema migrations and regenerating `database.types.ts` will catch schema drift at compile time.

7. **Move Stats & Gate Entry Aggregations to SQL/RPC**
   - `app/api/admin/stats/route.ts` and `app/api/admin/entries/route.ts` currently load rows into Node memory to compute totals and counts.
   - **Action:** Move `COUNT` / `SUM` aggregations into PostgreSQL queries or RPCs so dashboard load times stay fast as registrations grow.

8. **Use Distributed Rate Limiting on Auth & Booking Endpoints**
   - `lib/security/rate-limit.ts` uses a process-local in-memory `Map`, which does not share state across serverless instances.
   - **Action:** Back rate limiting with Redis/Upstash or database/edge storage and cover `/api/admin/auth/login`, `/api/account/forgot-password`, and `/api/booking/create`.

---

### Low Priority (Cleanups)

9. **Pin Package Versions & Prune Unused Dependencies**
   - Pin `"latest"` dependencies in `package.json` to explicit semver ranges and remove unused `pg` / `@types/pg` packages if Supabase client APIs remain the only DB layer.

10. **Standardize Request Body Validation with Zod**
    - Add Zod schemas across API route handlers for uniform input validation and clearer `400` error messages.

---

## 2. Simple UI/UX Suggestions (High Impact, Low Complexity)

1. **Streamline Confirm & Send (`components/admin/RegistrationsWorkspace.tsx`)**
   - Move secondary filters (`source`, `dateFrom`, `dateTo`, etc.) behind a collapsible **"More Filters"** toggle so admins mainly see Event, Search, and Status at a glance.
   - Add a clear confirmation modal before bulk-sending emails (e.g., *"Confirm and email 25 selected attendees?"*) to prevent accidental sends.

2. **Add One-Tap Desk Presets & Manual Pass Input (`app/admin/scanner/page.tsx`)**
   - Keep the existing `Auto Goodies` / `Auto Food` toggles and `Hands-Free Auto-Next (1.5s)` mode, and add quick 1-tap desk preset buttons:
     - **Entry Only**
     - **Entry + Goodies**
     - **Entry + Food**
     - **All-in-One**
   - Add a small fallback text input for manual pass codes (e.g., `AWS26-...`) in case a phone screen is cracked or brightness is too low for the camera.

3. **Show Food & Goodies Counts on the Main Dashboard (`app/admin/page.tsx`)**
   - The Live Gate Entry banner on `/admin` currently focuses on Entry scanned vs. not scanned, while `/api/admin/entries` already calculates `swagClaimedCount` and `lunchClaimedCount`.
   - Surfacing Food and Goodies claimed totals directly on `/admin` lets organizers monitor catering and kit inventory without switching pages.

4. **Pre-Filter Newly Imported Attendees (`app/admin/csv-import/page.tsx`)**
   - In Step 3 after an Excel/CSV or Google Sheet import succeeds, link directly to `/admin/pending-verification?source=CSV_IMPORT` so organizers land straight on the newly imported batch.

5. **Adapt Dashboard Cards for Free / External-Form Events (`app/admin/page.tsx`)**
   - When an event uses free passes or an external Google Form + Excel import workflow, hide or collapse the Revenue banner and Daily Sales Chart so the dashboard stays minimal and focused.

---

## 3. Event-Day Operational Guardrails

- **Do Not Gate CI on `npm run lint` Yet:** Until `eslint.config.mjs` is added, run `npm run typecheck`, `npm test`, and `npm run build` as the required pre-push verification gates.
- **Least-Privilege Roles for Volunteers:** Issue **`scanner`** accounts (not `organizer` or `super_admin`) to gate volunteers so they can check in attendees, Food, and Goodies without access to pass reset (`POST /api/pass/reset`) or entry deletion (`DELETE /api/pass/verify-entry`) actions.
- **Run a 1-Attendee End-to-End Dry Run First:** Before confirming a whole spreadsheet batch, test **1 internal team email** through all 4 steps:
  1. Import (`Excel/CSV` or `Google Sheet`)
  2. Admin-Only **Confirm & Send**
  3. Verify the customized email & QR/PDF ticket arrives cleanly
  4. Scan the QR code on `/admin/scanner` to test **Entry**, **Food**, and **Goodies** check-in.
