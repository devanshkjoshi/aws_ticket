# AWS SBG LJIET — Team Operations & Developer Guide

Platform for managing **AWS Student Builder Group (LJIET Chapter)** events (currently configured for **CloudCraft – AWS Hands-On Workshop**), attendee Excel/CSV & Google Sheet imports, admin-confirmed QR ticket generation, themed email dispatch, and gate check-in for **Entry, Food, and Goodies**.

---

## 1. Core Workflow Overview

```text
Excel (.xlsx / .csv) OR Google Form/Sheet
        │
        ▼
[1] Pending Queue (/admin/pending-verification)   <-- No emails sent yet
        │
        ▼  Admin clicks Confirm & Send (single or bulk)
[2] Auto-Generate Unique QR + PDF Ticket + Send Themed Email
        │
        ▼  At the Event Gate
[3] QR Scanner (/admin/scanner) -> Marks Entry, Food & Goodies
```

**Key rules built into the platform:**
- **Admin-only ticket confirmation:** Imported or form-submitted rows always land in `PENDING_VERIFICATION` first. QR codes and confirmation emails are only sent after an Admin confirms them.
- **Admin-only email theme:** Only `super_admin` and `organizer` accounts can edit the email colors, header, branding, and message template (`/admin/email-templates`).
- **Strict event lock at the gate:** Scanners must select the active event before scanning; passes from another event are rejected automatically.

---

## 2. Team Roles & Access

| Role | Where They Sign In | What They Can Access |
| :--- | :--- | :--- |
| **`super_admin` / `organizer`** | `/admin/login` | Full Admin Control Center: Dashboard, Excel/CSV Import, Google Sheet Sync, Confirm & Send Tickets, Mail Theme & Templates, Events, SMTP & Settings, QR Scanner, Live Entry/Food/Goodies Log, Reports. |
| **`scanner`** (Gate Team) | `/admin/login` | Redirected strictly to `/admin/scanner`. Blocked from all admin pages and organizer APIs. |
| **Attendee** | `/account/login` & `/portal` | Public event pages, booking, personal portal, and their `/pass/<passId>` QR ticket. |

---

## 3. Role Playbooks

### A. Operations / Registration Lead
1. **Import Attendees via Excel or CSV** (`/admin/csv-import`):
   - Select the target Event (e.g., `CloudCraft – AWS Hands-On Workshop`).
   - Download the starter template (**Excel Template (.xlsx)** or **CSV**) if needed, or upload your `.xlsx` / `.csv` file.
   - Review the auto-detected column mapping and duplicate check, then click **Import to Pending Queue**.
2. **Or Connect Google Sheet Auto-Sync** (`/admin/google-forms`):
   - Click **Connect Sheet / Form** (or **Prefill CloudCraft Sheet**), save to generate a webhook secret, and copy the **Google Sheet Script**.
   - In your Google Sheet: open **Extensions → Apps Script**, paste the script, save, and run **`setupSheetTrigger`** once (requires your app to be hosted on a public HTTPS URL like Vercel).
   - Run **`syncAllSheetRows`** to backfill existing rows. Every new Google Form submission will then automatically enter **Pending Confirmation**.
   - *Tip:* If your Google Sheet is shared as **Anyone with the link → Viewer**, you can also pull rows anytime from `/admin/csv-import` using **Fetch Sheet Rows**.
3. **Confirm & Send QR Emails** (`/admin/pending-verification`):
   - Review pending attendees and click **Verify & Send** (or select multiple rows for bulk confirmation).
   - Each confirmed attendee gets a unique 64-character `qr_token`, a human-readable code (`AWS26-XXXXXX`), a downloadable PDF pass, and a confirmation email.
   - If SMTP fails for any row, retry without regenerating/duplicating the QR pass via **Failed Emails** (`/admin/failed-emails`).

### B. Design / Communications Lead (Admin Only)
1. **Configure SMTP** (`/admin/settings`):
   - Enter SMTP host (e.g., `smtp.gmail.com` or `email-smtp.<region>.amazonaws.com`), port (`587`), username, and app password, then click **Test Connection**.
   - SMTP passwords are encrypted at rest with AES-256-GCM before saving to the database.
2. **Edit Email Theme & Copy** (`/admin/email-templates`):
   - Switch presets or customize colors, badge text, header, CTA button visibility, and dynamic template placeholders (`{{attendee_name}}`, `{{ticket_id}}`, `{{event_name}}`, `{{pass_url}}`, etc.) with live desktop/mobile preview.

### C. Gate / Volunteer Team (Event Day)
1. Sign in at `/admin/login` with your **Scanner** credentials → opens `/admin/scanner`.
2. Select the **Active Gate Event** at the top.
3. Choose how counters behave:
   - **Entry** is always marked automatically on valid scan (duplicate scans show `ALREADY_USED` with original check-in timestamp).
   - Toggle **Auto Goodies** and/or **Auto Food** ON if your desk issues them at the same counter, or leave OFF to tap/toggle them individually inside the scan result card.
   - Enable **Hands-Free Auto-Next (1.5s)** for fast gate lines and keep audio chimes ON for instant feedback.
4. Track live totals and export attendance CSV anytime from `/admin/entries`.

---

## 4. Local Development Setup

### Prerequisites
- Node.js `20+` (tested on Node `24.19`)
- `npm ci` inside the repo root (`aws_ticket`)

### Option 1: Run Locally Without Supabase (Quick Testing Mode)
Create `.env.local` in the project root (already git-ignored):

```env
NEXT_PUBLIC_APP_URL=http://localhost:3000
ADMIN_SESSION_SECRET=replace-with-a-random-32-plus-char-secret
EMAIL_ENCRYPTION_KEY=replace-with-a-random-32-plus-char-secret
ADMIN_USERNAME=admin
ADMIN_PASSWORD=your-local-admin-password
SCANNER_USERNAME=scanner
SCANNER_PASSWORD=your-local-scanner-password
LOCAL_DEMO_DB=true
```

> **Note:** Avoid `#` in unquoted `.env` passwords (`dotenv` treats `#` as an inline comment). With `LOCAL_DEMO_DB=true` and no Supabase keys, the app uses a local git-ignored JSON store (`.local-db.json`) pre-seeded with `CloudCraft – AWS Hands-On Workshop` and 5 sample pending attendees. `LOCAL_DEMO_DB` is strictly disabled when `NODE_ENV === "production"`.

### Option 2: Run Locally With Supabase
Remove `LOCAL_DEMO_DB=true` (or leave it — real Supabase env vars take priority) and add:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

### Commands
```bash
npm run dev        # Start Next.js dev server at http://localhost:3000
npm run typecheck  # TypeScript check (tsc --noEmit)
npm test           # Run unit & security test suite (tests/*.test.ts)
npm run build      # Production build verification
```

---

## 5. Production Deployment Checklist (Vercel + Supabase)

Before pushing to `main` for live deployment, verify these Environment Variables in **Vercel → Project Settings → Environment Variables**:

- **Required:**
  - `ADMIN_SESSION_SECRET` — 32+ character random string (required in production; admin login fails closed if missing).
  - `NEXT_PUBLIC_APP_URL` — Your live `https://...` domain URL (used in pass links and emails).
  - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- **Recommended / Feature-Specific:**
  - `EMAIL_ENCRYPTION_KEY` — Dedicated 32+ char key for encrypting SMTP credentials (falls back to `ADMIN_SESSION_SECRET` if omitted).
  - `ADMIN_USERNAME` / `ADMIN_PASSWORD` and `SCANNER_USERNAME` / `SCANNER_PASSWORD` — Needed only if logging in via env vars instead of database rows in `admin_users`.
  - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_WEBHOOK_SECRET` — If using paid Razorpay checkout.
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` — Optional env fallback if not configured via `/admin/settings`.
  - `EMAIL_WEBHOOK_SECRET`, `GOOGLE_FORMS_WEBHOOK_SECRET` — Optional global webhook secrets.

> **Security Reminder:** Never commit `.env.local`, `.local-db.json`, or API keys to git. Test checkout (`/checkout`, `/api/create-order`, `/api/verify-payment`) is automatically disabled in production unless `ENABLE_SANDBOX_CHECKOUT=true` or accessed by an authenticated admin.
