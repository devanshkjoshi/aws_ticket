# Technical Architecture & Module Reference

## 1. Tech Stack

- **Framework:** Next.js `16.3.5` (App Router + Turbopack + `proxy.ts` request guard)
- **Language:** TypeScript (`strict: true`), React, Tailwind CSS v4
- **Database & Auth:** Supabase (`@supabase/supabase-js`, `@supabase/ssr`) with a dev-only local JSON adapter (`lib/local-db/client.ts`)
- **Excel / CSV:** `exceljs` (`.xlsx` parsing & report/template generation) + custom RFC-4180 CSV parser/sanitizer
- **PDF & QR:** `qrcode`, `opentype.js` (bundled `fonts/*.ttf`), `sharp`, `pdf-lib`
- **Email & Payments:** `nodemailer` (pooled SMTP), `razorpay`

---

## 2. Directory Structure

```text
app/
  page.tsx                        # Public event catalog & featured event hero
  events/[slug]/page.tsx          # Public event detail page
  booking/page.tsx                # Public registration & checkout form
  pass/[passId]/page.tsx          # Digital QR pass view (UUID / qr_token / admin-gated)
  portal/page.tsx                 # Signed-in attendee pass wallet
  account/*                       # Attendee login, register, password reset
  admin/
    page.tsx                      # Control Center dashboard + 4-step workflow strip
    csv-import/page.tsx           # Excel (.xlsx) / CSV import + Google Sheet URL pull
    google-forms/page.tsx         # Google Sheet & Form auto-sync setup (Apps Script)
    pending-verification/page.tsx # Admin-only Confirm & Send queue
    email-templates/page.tsx      # Admin-only Mail Theme & Template editor
    scanner/page.tsx              # Mobile-first QR Gate Scanner (Entry, Food, Goodies)
    entries/page.tsx              # Live Entry, Food & Goodies tracker + CSV export
    registrations/page.tsx        # Full attendee & mail log workspace
    events/page.tsx               # Multi-event catalog & CloudCraft 1-click seed
    settings/page.tsx             # SMTP, admin users, and database cleanup
  api/
    admin/*                       # Organizer / super_admin API routes (requireAdminContext)
    pass/*                        # Pass retrieval, PDF download, gate verify-entry, reset
    booking/create/route.ts       # Public booking creation
    payment/*                     # Razorpay verification & webhook
    webhooks/*                    # Google Forms/Sheets & email delivery webhooks

components/
  admin/                          # Sidebar, bottom tabs, registrations workspace, modals
  scanner/                        # CameraScanner (html5-qrcode) & ScanResultModal
  pass/                           # DigitalPass & AwsPassTicket
  booking/, checkout/, common/    # Shared UI components

lib/
  admin/                          # HMAC session signing (auth.ts), RBAC guard (session.ts), bcrypt, audit
  cloudcraft-seed.ts              # Pure data seed for CloudCraft – AWS Hands-On Workshop
  event-config.ts                 # Event catalog, form config, pass tier/early-bird pricing
  local-db/client.ts              # Dev-only JSON DB adapter (.local-db.json)
  services/
    excel-parser.ts               # .xlsx <-> CSV & starter Excel template via exceljs
    csv-import.ts                 # Preview, duplicate detection & bulk ingest
    google-sheet.ts               # Safe Google Sheets URL parser & public CSV fetcher
    google-apps-script.ts         # Form & Sheet (onFormSubmit) Apps Script generators
    registration-ingest.ts        # Field normalization -> PENDING_VERIFICATION bookings
    registration-workflow.ts      # Verify -> QR generation -> PDF -> email + retry jobs
    ticket-service.ts             # Idempotent pass creation & PDF rendering
    bulk-processor.ts             # Concurrent batch execution via Next.js after()
  email/                          # Nodemailer SMTP provider, HTML/text template engine, themes
  pdf/, qr/, payments/, reports/  # PDF pass/certificate generators, QR tokens, Razorpay, Excel reports
  security/                       # AES-256-GCM crypto, PostgREST filter sanitizer, CSV sanitizer, webhook HMAC

proxy.ts                          # Request-level RBAC gate for /admin/* & /api/admin/* + Supabase SSR refresh
utils/supabase/                   # Supabase browser, server, middleware & admin clients
tests/                            # Node test runner (node --test) with custom TS ESM hook
```

---

## 3. Security & Auth Architecture

1. **Admin Sessions ([lib/admin/auth.ts](file:///d:/qr_system/aws_ticket/lib/admin/auth.ts)):**
   - Signed HMAC-SHA256 `httpOnly` cookie (`aws_sbg_admin_session`) using Web Crypto.
   - Fails closed in production if `ADMIN_SESSION_SECRET` is missing.
   - Authenticates against Supabase `admin_users` (bcryptjs) or explicitly configured env vars (`ADMIN_USERNAME` / `ADMIN_PASSWORD`, `SCANNER_USERNAME` / `SCANNER_PASSWORD`).
2. **Defense-in-Depth RBAC ([proxy.ts](file:///d:/qr_system/aws_ticket/proxy.ts) + [lib/admin/session.ts](file:///d:/qr_system/aws_ticket/lib/admin/session.ts)):**
   - `proxy.ts` blocks unauthenticated `/admin/*` and `/api/admin/*` traffic and confines `scanner` role to `/admin/scanner`.
   - Every admin API route also enforces `requireAdminContext(request)` (allowing `super_admin` and `organizer`).
   - Gate scanning (`POST /api/pass/verify-entry`) permits `super_admin`, `organizer`, and `scanner`.
3. **Data & Secret Protection:**
   - SMTP passwords in `email_settings.password_encrypted` are encrypted with AES-256-GCM ([lib/security/crypto.ts](file:///d:/qr_system/aws_ticket/lib/security/crypto.ts)).
   - Pass endpoints ([app/api/pass/[passId]/route.ts](file:///d:/qr_system/aws_ticket/app/api/pass/[passId]/route.ts), [app/api/pass/[passId]/pdf/route.ts](file:///d:/qr_system/aws_ticket/app/api/pass/[passId]/pdf/route.ts), [app/pass/[passId]/page.tsx](file:///d:/qr_system/aws_ticket/app/pass/[passId]/page.tsx)) reject guessable `pass_code` enumeration unless an admin session or matching `qr_token` is supplied.
   - CSV exports neutralize formula injection (`=`, `+`, `-`, `@`) via [lib/security/csv-sanitize.ts](file:///d:/qr_system/aws_ticket/lib/security/csv-sanitize.ts).
   - Webhook endpoints verify timing-safe secrets / HMAC-SHA256 signatures via [lib/security/webhook-auth.ts](file:///d:/qr_system/aws_ticket/lib/security/webhook-auth.ts).
