import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  sanitizeCsvCell,
  sanitizeImportedText,
  buildSafeCsv,
  parseCsvContent,
} from "../lib/security/csv-sanitize";
import { verifyWebhookAuth, generateWebhookSecret } from "../lib/security/webhook-auth";
import { checkRateLimit } from "../lib/security/rate-limit";
import {
  renderEmailTemplate,
  renderPostEventEmail,
  DEFAULT_TICKET_CONFIRMATION_TEMPLATE,
  htmlToPlainText,
  applyTemplateMailMode,
  extractTemplateMailMode,
} from "../lib/email/template-engine";
import { EMAIL_THEME_PRESETS } from "../lib/email/theme";
import {
  sanitizeDisplayName,
  buildAlignedFromHeader,
  isConsumerWebmailHost,
  buildSmtpMessageOptions,
} from "../lib/email/smtp";
import {
  clampDripSeconds,
  computeNextDripDelayMs,
  formatDripCountdown,
} from "../lib/email/drip-scheduler";
import { getPostEventAttendeeCandidates } from "../lib/services/post-event-status";
import {
  executeVolunteerBulkImport,
  normalizePastedVolunteerListToCsv,
  isVolunteerRecord,
} from "../lib/services/volunteer-import";
import {
  generateGoogleAppsScriptSnippet,
  generateGoogleSheetAppsScriptSnippet,
} from "../lib/services/google-apps-script";
import { parseGoogleSheetUrl, extractGoogleSourceId } from "../lib/services/google-sheet";
import { createLocalDbClient } from "../lib/local-db/client";
import { extractRegistrationFields } from "../lib/services/registration-ingest";
import { suggestColumnMapping, generateCsvTemplateString } from "../lib/services/csv-import";
import { parseExcelBufferToCsv, generateExcelTemplateBuffer } from "../lib/services/excel-parser";
import {
  signAdminSession,
  getAdminSession,
  validateCredentials,
  signScannerQuickLoginToken,
  verifyScannerQuickLoginToken,
  ADMIN_COOKIE_NAME,
} from "../lib/admin/auth";
import { POST as verifyEntryRoute } from "../app/api/pass/verify-entry/route";
import { encryptSecret, decryptSecret } from "../lib/security/crypto";
import { sanitizePostgrestValue } from "../lib/security/postgrest";
import { generateQrToken } from "../lib/qr/generate-qr";
import { generateBrandedScannerQrPng } from "../lib/qr/generate-scanner-qr";
import { buildOpaqueQrPayload } from "../lib/qr/payload";
import { generatePassPdf } from "../lib/pdf/generate-pass-pdf";
import { generateCertificatePdf } from "../lib/pdf/generate-certificate-pdf";
import { createDefaultCertificateTemplate } from "../lib/pdf/certificate-types";
import { computeNextRetryIso, normalizeAttendeeDisplayName } from "../lib/services/registration-workflow";
import { generateUniqueTicketCode } from "../lib/services/ticket-service";
import { extractGoogleDriveFileId, parseMediaLinks, collectRegistrationMedia } from "../lib/media/google-drive";

describe("Security & CSV Sanitization", () => {
  it("neutralizes spreadsheet formula injection on CSV export", () => {
    assert.equal(sanitizeCsvCell("=CMD('calc')"), "'=CMD('calc')");
    assert.equal(sanitizeCsvCell("+1+2"), "'+1+2");
    assert.equal(sanitizeCsvCell("-2+3"), "'-2+3");
    assert.equal(sanitizeCsvCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
    assert.equal(sanitizeCsvCell("Normal Name"), "Normal Name");
    assert.equal(sanitizeCsvCell('Quote "test", comma'), '"Quote ""test"", comma"');
  });

  it("parses UTF-8 BOM CSV with quoted newlines and commas", () => {
    const raw = '\uFEFF"Full Name","Email","Notes"\r\n"Patel, Riya","riya@ljku.edu.in","Line 1\nLine 2"';
    const { headers, rows } = parseCsvContent(raw);
    assert.deepEqual(headers, ["Full Name", "Email", "Notes"]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0][0], "Patel, Riya");
    assert.equal(rows[0][1], "riya@ljku.edu.in");
    assert.equal(rows[0][2], "Line 1\nLine 2");
  });

  it("strips dangerous formula prefixes on imported text and generates valid CSV template", () => {
    assert.equal(sanitizeImportedText("=HYPERLINK(\"evil\")"), 'HYPERLINK("evil")');
    const tpl = generateCsvTemplateString();
    assert.ok(tpl.startsWith("\uFEFF"));
    assert.ok(tpl.includes("Full Name"));
    assert.ok(tpl.includes("UPI Transaction ID"));

    const safeExport = buildSafeCsv(["Name", "Formula"], [["Alice", "=1+1"]]);
    assert.ok(safeExport.includes("'=1+1"));
  });
});

describe("Webhook Authentication & Rate Limiting", () => {
  it("verifies timing-safe secret and HMAC-SHA256 webhook signatures", async () => {
    const crypto = await import("crypto");
    const secret = generateWebhookSecret();
    const rawBody = JSON.stringify({ googleFormId: "form_123", submissions: [] });
    const sig = "sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

    assert.equal(
      verifyWebhookAuth({ rawBody, providedSignature: sig, expectedSecret: secret }),
      true
    );
    assert.equal(
      verifyWebhookAuth({ rawBody, providedSecret: `Bearer ${secret}`, expectedSecret: secret }),
      true
    );
    assert.equal(
      verifyWebhookAuth({ rawBody, providedSecret: "wrong_secret", expectedSecret: secret }),
      false
    );
    assert.equal(
      verifyWebhookAuth({ rawBody: rawBody + "tamper", providedSignature: sig, expectedSecret: secret }),
      false
    );
  });

  it("enforces sliding-window rate limits", () => {
    const key = `test-rl-${Date.now()}`;
    for (let i = 0; i < 3; i++) {
      assert.equal(checkRateLimit(key, 3, 10_000).allowed, true);
    }
    assert.equal(checkRateLimit(key, 3, 10_000).allowed, false);
  });
});

describe("Dynamic Form & CSV Field Mapping", () => {
  it("extracts arbitrary form/CSV columns into normalized fields and preserves custom responses", () => {
    const raw = {
      "Participant Name": "Devansh Joshi",
      "E-mail Address": "DEVANSH@LJKU.EDU.IN",
      "WhatsApp Number": "+91 98765-43210",
      "College Name": "LJIET Ahmedabad",
      "Branch": "Computer Engineering",
      "Current Year": "3rd Year",
      "Ticket Tier": "VIP Architect Pass",
      "Qty": "2",
      "Amount Paid": "₹699",
      "UTR": "432198765432",
      "T-Shirt Size": "L",
    };

    const mapped = extractRegistrationFields(raw);
    assert.equal(mapped.fullName, "Devansh Joshi");
    assert.equal(mapped.email, "devansh@ljku.edu.in");
    assert.equal(mapped.mobileNumber, "9876543210");
    assert.equal(mapped.collegeInstitution, "LJIET Ahmedabad");
    assert.equal(mapped.department, "Computer Engineering");
    assert.equal(mapped.passCategory, "VIP Architect Pass");
    assert.equal(mapped.numPasses, 2);
    assert.equal(mapped.amount, 699);
    assert.equal(mapped.upiTransactionId, "432198765432");
    assert.ok(mapped.customResponses.some((r) => r.label === "T-Shirt Size" && r.value === "L"));
  });

  it("suggests interactive CSV column mappings accurately", () => {
    const suggestion = suggestColumnMapping([
      "Full Name",
      "Email",
      "Contact",
      "Transaction ID",
      "Amount Paid",
      "Pass Type",
    ]);
    assert.equal(suggestion["Full Name"], "fullName");
    assert.equal(suggestion["Email"], "email");
    assert.equal(suggestion["Contact"], "mobileNumber");
    assert.equal(suggestion["Transaction ID"], "upiTransactionId");
    assert.equal(suggestion["Amount Paid"], "amount");
    assert.equal(suggestion["Pass Type"], "passCategory");
  });

  it("generates and parses an Excel (.xlsx) workbook into normalized CSV rows", async () => {
    const xlsxBuf = await generateExcelTemplateBuffer();
    assert.ok(Buffer.isBuffer(xlsxBuf));
    assert.ok(xlsxBuf.length > 1000);

    const csvText = await parseExcelBufferToCsv(xlsxBuf);
    const { headers, rows } = parseCsvContent(csvText);
    assert.ok(headers.includes("Full Name"));
    assert.ok(headers.includes("Email Address"));
    assert.equal(rows.length, 1);
    assert.equal(rows[0][0], "Riya Patel");
    assert.equal(rows[0][1], "riya.patel@ljku.edu.in");
  });

  it("generates Google Apps Script with webhook URL, form ID, and HMAC signing", () => {
    const script = generateGoogleAppsScriptSnippet({
      webhookUrl: "https://example.com/api/webhooks/google-forms",
      googleFormId: "1FAIpQLSfTestFormId",
      webhookSecret: "whsec_test_123",
    });
    assert.ok(script.includes("1FAIpQLSfTestFormId"));
    assert.ok(script.includes("computeHmacSha256Signature"));
    assert.ok(script.includes("syncAllResponses"));
  });

  it("parses Google Sheets URLs safely and generates Sheet onFormSubmit Apps Script", () => {
    const url =
      "https://docs.google.com/spreadsheets/d/1r-iG7AweYvxHsn9SA9szL4jd4rJH-tjwuie78afmn9c/edit?resourcekey=&gid=721793727#gid=721793727";
    const parsed = parseGoogleSheetUrl(url);
    assert.ok(parsed);
    assert.equal(parsed.spreadsheetId, "1r-iG7AweYvxHsn9SA9szL4jd4rJH-tjwuie78afmn9c");
    assert.equal(parsed.gid, "721793727");
    assert.equal(parseGoogleSheetUrl("https://evil.example.com/spreadsheets/d/1234567890"), null);

    const extracted = extractGoogleSourceId(url);
    assert.equal(extracted?.id, "1r-iG7AweYvxHsn9SA9szL4jd4rJH-tjwuie78afmn9c");
    assert.equal(extracted?.kind, "sheet");

    const sheetScript = generateGoogleSheetAppsScriptSnippet({
      webhookUrl: "https://example.com/api/webhooks/google-forms",
      spreadsheetId: parsed.spreadsheetId,
      sheetGid: parsed.gid,
      webhookSecret: "whsec_sheet_123",
    });
    assert.ok(sheetScript.includes("setupSheetTrigger"));
    assert.ok(sheetScript.includes("onSheetFormSubmit"));
    assert.ok(sheetScript.includes("syncAllSheetRows"));
    assert.ok(sheetScript.includes("721793727"));
    assert.ok(sheetScript.includes("1r-iG7AweYvxHsn9SA9szL4jd4rJH-tjwuie78afmn9c"));
  });
});

describe("Email Template Engine & Exponential Backoff", () => {
  it("renders default confirmation template with XSS-safe HTML escaping", () => {
    const rendered = renderEmailTemplate({
      subject: DEFAULT_TICKET_CONFIRMATION_TEMPLATE.subject,
      bodyText: DEFAULT_TICKET_CONFIRMATION_TEMPLATE.body_text,
      variables: {
        event_name: "Cloud Ignite 2026",
        attendee_name: "<script>alert(1)</script>Riya",
        registration_id: "REG26-ABCD12",
        ticket_id: "AWS26-998877",
      },
    });
    assert.equal(rendered.subject, "Your Registration is Confirmed – Cloud Ignite 2026");
    assert.ok(rendered.text.includes("Registration ID: REG26-ABCD12"));
    assert.ok(rendered.text.includes("Ticket ID: AWS26-998877"));
    assert.ok(rendered.text.includes("AWS Student Builder Group – LJIET"));
    assert.ok(!rendered.html.includes("<script>alert(1)</script>"));
    assert.ok(rendered.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;Riya"));
    assert.ok(rendered.html.includes("#0F172A"));
    assert.ok(rendered.html.includes("DIGITAL TICKET ID"));

    const lightRendered = renderEmailTemplate({
      subject: DEFAULT_TICKET_CONFIRMATION_TEMPLATE.subject,
      bodyText: DEFAULT_TICKET_CONFIRMATION_TEMPLATE.body_text,
      variables: {
        event_name: "Cloud Summit",
        attendee_name: "Dev",
        registration_id: "REG-2",
        ticket_id: "AWS26-111111",
        pass_url: "https://tempdemodevansh.vercel.app/pass/sample",
      },
      theme: EMAIL_THEME_PRESETS["aws-light-minimal"].theme,
    });
    assert.ok(lightRendered.html.includes("#0972D3"));

    const noCtaRendered = renderEmailTemplate({
      subject: DEFAULT_TICKET_CONFIRMATION_TEMPLATE.subject,
      bodyText: DEFAULT_TICKET_CONFIRMATION_TEMPLATE.body_text,
      variables: {
        event_name: "Cloud Summit",
        attendee_name: "Dev",
        registration_id: "REG-3",
        ticket_id: "AWS26-222222",
        pass_url: "https://tempdemodevansh.vercel.app/pass/hidden",
      },
      theme: { showCtaButton: false },
    });
    assert.equal(noCtaRendered.html.includes("View Digital QR Ticket"), false);
    assert.equal(noCtaRendered.html.includes("/pass/hidden"), false);

    const postEvent = renderEmailTemplate({
      subject: "Thanks – {{event_name}}",
      bodyText: "Hi {{attendee_name}} <{{ticket_id}}>: {{certificate_url}}",
      variables: {
        event_name: "Cloud Ignite 2026",
        attendee_name: "Dev",
        registration_id: "REG-1",
        ticket_id: "AWS26-999999",
        certificate_url: "https://example.com/cert?id=1",
      },
      ctaUrl: "https://example.com/cert?id=1",
      ctaLabel: "Access Participation Certificate",
    });
    assert.ok(postEvent.html.includes("Access Participation Certificate"));
    assert.ok(postEvent.html.includes("https://example.com/cert?id=1"));

    // Rich formatting (Bold/Italic/Underline) + inline photo + Header Logo + Ticket Box/CTA preservation
    const richRendered = renderEmailTemplate({
      subject: "Welcome {{attendee_name}}",
      bodyText: "Hello Dev",
      bodyHtml:
        '<p><strong>Bold</strong> <em>Italic</em> <span style="text-decoration:underline;">Underlined</span></p>' +
        '<img src="/assets/ticket-aws-sbg-logo.png" onerror="alert(1)" />' +
        '<script>alert(2)</script><a href="javascript:alert(3)">Bad</a>',
      variables: {
        event_name: "CloudCraft",
        attendee_name: "Devansh",
        registration_id: "REG26-RICH01",
        ticket_id: "AWS26-RICH01",
        pass_url: "https://tempdemodevansh.vercel.app/pass/rich",
      },
      theme: {
        showHeaderLogo: true,
        headerLogoUrl: "/assets/aws-sbg-logo.png",
        headerLogoHeight: 44,
      },
      baseAppUrl: "https://tempdemodevansh.vercel.app",
    });
    assert.ok(richRendered.html.includes("<strong>Bold</strong>"));
    assert.ok(richRendered.html.includes("<em>Italic</em>"));
    assert.ok(richRendered.html.includes("text-decoration:underline;"));
    assert.ok(richRendered.html.includes("https://tempdemodevansh.vercel.app/assets/aws-sbg-logo.png"));
    assert.ok(richRendered.html.includes("https://tempdemodevansh.vercel.app/assets/ticket-aws-sbg-logo.png"));
    assert.ok(richRendered.html.includes("AWS26-RICH01"));
    assert.ok(richRendered.html.includes("View Digital QR Ticket"));
    assert.equal(richRendered.html.includes("<script>"), false);
    assert.equal(richRendered.html.includes("onerror="), false);
    assert.equal(richRendered.html.includes("javascript:"), false);

    // Plain Text Only (0% Template) vs Designed Mail mode (global theme & per-template override)
    const normalGlobalRendered = renderEmailTemplate({
      subject: "Quick update for {{attendee_name}}",
      bodyText: "Hi {{attendee_name}},\n\nSee you tomorrow at {{event_name}}!",
      variables: {
        event_name: "CloudCraft",
        attendee_name: "Devansh",
        registration_id: "REG26-NORM01",
        ticket_id: "AWS26-NORM01",
        pass_url: "https://tempdemodevansh.vercel.app/pass/norm",
      },
      theme: { mailStyle: "normal", showTicketBox: true, showCtaButton: true },
    });
    assert.equal(normalGlobalRendered.html, "");
    assert.equal(normalGlobalRendered.text, "Hi Devansh,\n\nSee you tomorrow at CloudCraft!");
    assert.equal(normalGlobalRendered.text.includes("<"), false);

    const markedHtml = applyTemplateMailMode("<p><strong>Note:</strong> Bring your laptop.</p>", "normal");
    assert.equal(extractTemplateMailMode(markedHtml).mailMode, "normal");
    assert.equal(htmlToPlainText(markedHtml), "Note: Bring your laptop.");
    const perTplNormal = renderEmailTemplate({
      subject: "Reminder – {{event_name}}",
      bodyText: "Note: Bring your laptop.",
      bodyHtml: markedHtml,
      variables: {
        event_name: "CloudCraft",
        attendee_name: "Devansh",
        registration_id: "REG26-N2",
        ticket_id: "AWS26-N2",
        pass_url: "https://tempdemodevansh.vercel.app/pass/n2",
      },
      theme: { mailStyle: "designed" },
    });
    assert.equal(perTplNormal.html, "");
    assert.equal(perTplNormal.text, "Note: Bring your laptop.");
    assert.equal(perTplNormal.text.includes("<"), false);

    // Post-Event Mailer: Feedback Form button/link + Certificate PDF attachment notice + Pure Plain Text vs Designed
    const postFeedbackDesigned = renderPostEventEmail({
      subject: "Feedback & Cert – {{event_name}}",
      bodyText: "Hello {{attendee_name}},\n\nThanks for joining!",
      variables: {
        event_name: "CloudCraft",
        attendee_name: "Devansh",
        registration_id: "REG26-P1",
        ticket_id: "AWS26-P1",
      },
      feedbackUrl: "https://forms.gle/testfeedback",
      certificateUrl: "https://drive.google.com/drive/folders/abc",
      hasPdfAttachment: true,
      theme: { mailStyle: "designed" },
    });
    assert.ok(postFeedbackDesigned.html.includes("Submit Quick Feedback"));
    assert.ok(postFeedbackDesigned.html.includes("https://forms.gle/testfeedback"));
    assert.ok(postFeedbackDesigned.html.includes("Access Participation Certificate"));
    assert.ok(postFeedbackDesigned.html.includes("personalized PDF Certificate is attached"));
    assert.ok(postFeedbackDesigned.text.includes("Feedback Form: https://forms.gle/testfeedback"));

    const postFeedbackNormal = renderPostEventEmail({
      subject: "Feedback Only – {{event_name}}",
      bodyText: "Hi {{attendee_name}},\n\nPlease share feedback.",
      variables: {
        event_name: "CloudCraft",
        attendee_name: "Devansh",
        registration_id: "REG26-P2",
        ticket_id: "AWS26-P2",
      },
      feedbackUrl: "https://forms.gle/onlyfeedback",
      hasPdfAttachment: false,
      theme: { mailStyle: "normal" },
    });
    assert.equal(postFeedbackNormal.html, "");
    assert.equal(
      postFeedbackNormal.text,
      "Hi Devansh,\n\nPlease share feedback.\n\nFeedback Form: https://forms.gle/onlyfeedback"
    );
    assert.equal(postFeedbackNormal.text.includes("<"), false);

    // SMTP message options omit HTML completely for pure plain text delivery
    const plainSmtpOpts = buildSmtpMessageOptions({
      from: '"AWS Student Builder Group - LJIET" <awssbg_ljiet@ljku.edu.in>',
      fromEmail: "awssbg_ljiet@ljku.edu.in",
      to: "student@example.com",
      subject: "Quick Update",
      text: normalGlobalRendered.text,
      html: normalGlobalRendered.html,
    });
    assert.equal("html" in plainSmtpOpts, false);
    assert.equal(plainSmtpOpts.text, "Hi Devansh,\n\nSee you tomorrow at CloudCraft!");

    // Anti-spam sender alignment & plain-text generation
    assert.equal(sanitizeDisplayName("AWS STUDENT BUILDER GROUP"), "AWS Student Builder Group - LJIET");
    assert.equal(sanitizeDisplayName("THE CELESTIA PARTY 2026"), "AWS Student Builder Group - LJIET");
    const aligned = buildAlignedFromHeader({
      host: "smtp.gmail.com",
      smtpUser: "sender@gmail.com",
      requestedFromEmail: "other@gmail.com",
      requestedFromName: "AWS STUDENT BUILDER GROUP",
      replyTo: "aws.sbg.ljiet@gmail.com",
    });
    assert.equal(aligned.fromEmail, "sender@gmail.com");
    assert.equal(aligned.replyToEmail, "aws.sbg.ljiet@gmail.com");
    assert.ok(aligned.fromHeader.includes("AWS Student Builder Group - LJIET"));

    assert.equal(isConsumerWebmailHost("smtp.gmail.com"), true);
    assert.equal(isConsumerWebmailHost("email-smtp.ap-south-1.amazonaws.com"), false);
    const alignedNoReplyTo = buildAlignedFromHeader({
      host: "smtp.gmail.com",
      smtpUser: "sender@gmail.com",
      requestedFromEmail: "other@gmail.com",
      requestedFromName: "AWS Student Builder Group",
    });
    assert.equal(alignedNoReplyTo.fromEmail, "sender@gmail.com");
    assert.equal(alignedNoReplyTo.replyToEmail, "sender@gmail.com");

    assert.equal(htmlToPlainText("<p>Hello <strong>Riya</strong></p>"), "Hello Riya");
  });

  it("computes increasing exponential backoff delays", () => {
    const t1 = new Date(computeNextRetryIso(1, 60)).getTime();
    const t2 = new Date(computeNextRetryIso(2, 60)).getTime();
    const t3 = new Date(computeNextRetryIso(3, 60)).getTime();
    assert.ok(t2 > t1);
    assert.ok(t3 > t2);
  });

  it("normalizes and validates admin attendee name edits", () => {
    assert.deepEqual(normalizeAttendeeDisplayName("  devansh   joshi \n "), {
      valid: true,
      cleanName: "devansh joshi",
    });
    assert.equal(normalizeAttendeeDisplayName("A").valid, false);
    assert.equal(normalizeAttendeeDisplayName("   ").valid, false);
    assert.equal(normalizeAttendeeDisplayName("X".repeat(121)).valid, false);
  });
});

describe("Admin RBAC Session & Non-Guessable Ticket PDF Generation", () => {
  it("signs and verifies RBAC session tokens and rejects tampering", async () => {
    const token = await signAdminSession("lead_admin", "super_admin", "00000000-0000-0000-0000-000000000001");
    const session = await getAdminSession(token);
    assert.ok(session);
    assert.equal(session.username, "lead_admin");
    assert.equal(session.role, "super_admin");
    assert.equal(session.adminId, "00000000-0000-0000-0000-000000000001");

    const tampered = token.slice(0, -4) + "AAAA";
    assert.equal(await getAdminSession(tampered), null);

    // Rejects legacy hardcoded default passwords when env vars are unset
    const prevAdminPass = process.env.ADMIN_PASSWORD;
    const prevScannerPass = process.env.SCANNER_PASSWORD;
    delete process.env.ADMIN_PASSWORD;
    delete process.env.SCANNER_PASSWORD;
    try {
      assert.equal(await validateCredentials("admin", "awssbg2026"), null);
      assert.equal(await validateCredentials("scanner", "gate2026"), null);
    } finally {
      if (prevAdminPass !== undefined) process.env.ADMIN_PASSWORD = prevAdminPass;
      if (prevScannerPass !== undefined) process.env.SCANNER_PASSWORD = prevScannerPass;
    }

    // Signed scanner quick-login token stays strictly locked to scanner role & rejects admin session swap
    const quick = await signScannerQuickLoginToken({
      username: "gate_vol_1",
      adminId: "00000000-0000-0000-0000-000000000099",
      expiresInHours: 12,
    });
    const verifiedQuick = await verifyScannerQuickLoginToken(quick.token);
    assert.ok(verifiedQuick);
    assert.equal(verifiedQuick.username, "gate_vol_1");
    assert.equal(verifiedQuick.role, "scanner");
    assert.equal(verifiedQuick.purpose, "scanner_quick_login");
    assert.equal(await verifyScannerQuickLoginToken(token), null);
    assert.equal(await verifyScannerQuickLoginToken(quick.token.slice(0, -4) + "ZZZZ"), null);

    const qrPng = await generateBrandedScannerQrPng({
      quickLoginUrl: `https://tempdemodevansh.vercel.app/api/admin/auth/scanner-link?token=${quick.token}`,
      usernameLabel: "gate_vol_1",
    });
    assert.ok(Buffer.isBuffer(qrPng) && qrPng.length > 5000);
    assert.equal(qrPng.subarray(1, 4).toString("ascii"), "PNG");
  });

  it("encrypts and decrypts secrets with AES-256-GCM and sanitizes PostgREST filter values", () => {
    const prevSecret = process.env.ADMIN_SESSION_SECRET;
    process.env.ADMIN_SESSION_SECRET = "unit_test_secret_key_for_encryption_32bytes";
    try {
      const cipher = encryptSecret("my-smtp-app-password");
      assert.ok(cipher.startsWith("enc:v1:"));
      assert.notEqual(cipher, "my-smtp-app-password");
      assert.equal(decryptSecret(cipher), "my-smtp-app-password");
      assert.equal(decryptSecret("legacy-plaintext"), "legacy-plaintext");
    } finally {
      if (prevSecret === undefined) delete process.env.ADMIN_SESSION_SECRET;
      else process.env.ADMIN_SESSION_SECRET = prevSecret;
    }

    assert.equal(sanitizePostgrestValue("test,id.eq.1()"), "testid.eq.1");
  });

  it("seeds CloudCraft event + 5 pending attendees in local JSON DB and supports atomic QR entry RPC", async () => {
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const tmpFile = path.join(os.tmpdir(), `aws-sbg-local-test-${Date.now()}.json`);
    try {
      const db = createLocalDbClient(tmpFile);
      const { data: bookings, count } = await db
        .from("bookings")
        .select("*, events(id, title)", { count: "exact" })
        .eq("payment_status", "PENDING_VERIFICATION");

      assert.equal(count, 5);
      assert.equal(bookings.length, 5);
      assert.equal(bookings[0].events.title, "CloudCraft – AWS Hands-On Workshop");

      const qrToken = generateQrToken();
      const { data: pass } = await db
        .from("passes")
        .insert({
          booking_id: bookings[0].id,
          event_id: bookings[0].event_id,
          event_title: bookings[0].events.title,
          pass_code: "AWS26-LOCAL1",
          qr_token: qrToken,
          attendee_name: bookings[0].full_name,
          enrollment_id: bookings[0].enrollment_id,
          pass_type_name: "Workshop Pass",
          status: "ACTIVE",
          entry_status: "NOT_ENTERED",
        })
        .select("*")
        .single();

      assert.equal(pass.pass_code, "AWS26-LOCAL1");

      const firstScan = await db.rpc("verify_and_mark_entry", {
        p_qr_token: qrToken,
        p_event_id: bookings[0].event_id,
      });
      assert.equal(firstScan.data.status, "SUCCESS");

      const secondScan = await db.rpc("verify_and_mark_entry", {
        p_qr_token: qrToken,
        p_event_id: bookings[0].event_id,
      });
      assert.equal(secondScan.data.status, "ALREADY_USED");
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });

  it("handles COMBO QR scans atomically and scopes toggle_counter by eventId", async () => {
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const tmpFile = path.join(os.tmpdir(), `aws-sbg-combo-test-${Date.now()}.json`);

    const prevLocalDemo = process.env.LOCAL_DEMO_DB;
    const prevLocalPath = process.env.LOCAL_DB_PATH;
    const prevSupaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevSupaKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    process.env.LOCAL_DEMO_DB = "true";
    process.env.LOCAL_DB_PATH = tmpFile;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    try {
      const db = createLocalDbClient(tmpFile);
      const { data: bookings } = await db
        .from("bookings")
        .select("*")
        .limit(1);
      const booking = bookings[0];
      const qrToken = generateQrToken();
      const { data: pass } = await db
        .from("passes")
        .insert({
          booking_id: booking.id,
          event_id: booking.event_id,
          event_title: "CloudCraft",
          pass_code: "AWS26-COMBO1",
          qr_token: qrToken,
          attendee_name: booking.full_name,
          enrollment_id: booking.enrollment_id,
          pass_type_name: "Workshop Pass",
          status: "ACTIVE",
          entry_status: "NOT_ENTERED",
        })
        .select("*")
        .single();

      const scannerToken = await signAdminSession("gate_team", "scanner", "00000000-0000-0000-0000-000000000002");
      const headers = {
        "Content-Type": "application/json",
        cookie: `${ADMIN_COOKIE_NAME}=${encodeURIComponent(scannerToken)}`,
      };

      const res1 = await verifyEntryRoute(
        new Request("http://localhost:3000/api/pass/verify-entry", {
          method: "POST",
          headers,
          body: JSON.stringify({
            qrToken,
            eventId: booking.event_id,
            scanMode: "COMBO",
            counters: { entry: true, swag: true, lunch: true },
          }),
        })
      );
      const body1 = await res1.json();
      assert.equal(body1.status, "SUCCESS");
      assert.equal(body1.entry_claimed, true);
      assert.equal(body1.swag_claimed, true);
      assert.equal(body1.lunch_claimed, true);

      const res2 = await verifyEntryRoute(
        new Request("http://localhost:3000/api/pass/verify-entry", {
          method: "POST",
          headers,
          body: JSON.stringify({
            qrToken,
            eventId: booking.event_id,
            scanMode: "COMBO",
            counters: { entry: true, swag: true, lunch: true },
          }),
        })
      );
      const body2 = await res2.json();
      assert.equal(body2.status, "ALREADY_USED");

      const wrongEventToggle = await verifyEntryRoute(
        new Request("http://localhost:3000/api/pass/verify-entry", {
          method: "POST",
          headers,
          body: JSON.stringify({
            action: "toggle_counter",
            passId: pass.id,
            eventId: "wrong-event-id",
            counter: "lunch",
            value: false,
          }),
        })
      );
      assert.equal(wrongEventToggle.status, 400);
    } finally {
      if (prevLocalDemo === undefined) delete process.env.LOCAL_DEMO_DB;
      else process.env.LOCAL_DEMO_DB = prevLocalDemo;
      if (prevLocalPath === undefined) delete process.env.LOCAL_DB_PATH;
      else process.env.LOCAL_DB_PATH = prevLocalPath;
      if (prevSupaUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevSupaUrl;
      if (prevSupaKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevSupaKey;
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });

  it("generates unique non-guessable QR tokens, ticket codes, and valid PDF buffers", async () => {
    const qr1 = generateQrToken();
    const qr2 = generateQrToken();
    assert.equal(qr1.length, 64);
    assert.notEqual(qr1, qr2);

    const opaquePayload = buildOpaqueQrPayload(qr1, "AWS26-TEST01");
    assert.equal(opaquePayload, qr1);
    assert.equal(/^https?:\/\//i.test(opaquePayload), false);
    assert.equal(
      buildOpaqueQrPayload(`https://tempdemodevansh.vercel.app/verify/${qr1}`, "AWS26-TEST01"),
      qr1
    );
    assert.equal(buildOpaqueQrPayload(null, "AWS26-TEST01"), "AWS26-TEST01");

    const code1 = generateUniqueTicketCode("AWS26");
    const code2 = generateUniqueTicketCode("AWS26");
    assert.match(code1, /^AWS26-[A-Z0-9]{6}$/);
    assert.notEqual(code1, code2);

    const pdfBuf = await generatePassPdf({
      passCode: code1,
      registrationCode: "REG26-TEST01",
      qrToken: qr1,
      attendeeName: "Riya Patel",
      enrollmentId: "24CS1021",
      passTypeName: "Builder Pass",
      eventTitle: "Cloud Ignite 2026",
      eventDate: "20 Dec 2026",
      eventTime: "9:00 AM Onwards",
      venueName: "LJIET Auditorium",
      venueLocation: "Ahmedabad",
      paidAmount: 249,
      paymentStatus: "Verified",
    });

    assert.ok(Buffer.isBuffer(pdfBuf));
    assert.ok(pdfBuf.length > 5000);
    assert.equal(pdfBuf.subarray(0, 5).toString("utf8"), "%PDF-");

    // Personalized PDF Certificate generation
    const certTemplate = createDefaultCertificateTemplate("evt-1");
    const certPdfBuf = await generateCertificatePdf({
      template: certTemplate,
      recipient: {
        attendeeName: "Riya Patel",
        eventName: "Cloud Ignite 2026",
        eventDate: "20 Dec 2026",
        passCategory: "Builder Pass",
        ticketId: code1,
        registrationId: "REG26-TEST01",
      },
    });
    assert.ok(Buffer.isBuffer(certPdfBuf));
    assert.ok(certPdfBuf.length > 5000);
    assert.equal(certPdfBuf.subarray(0, 5).toString("utf8"), "%PDF-");
  });
});

describe("Google Drive Photo & Receipt URL Resolution", () => {
  it("extracts Google Drive file IDs from open, view, uc, and bare upload IDs", () => {
    const sampleId = "1aBcDeFgHiJkLmNoPqRsTuVwXyZ012345";
    assert.equal(
      extractGoogleDriveFileId(`https://drive.google.com/open?id=${sampleId}`),
      sampleId
    );
    assert.equal(
      extractGoogleDriveFileId(`https://drive.google.com/file/d/${sampleId}/view?usp=sharing`),
      sampleId
    );
    assert.equal(
      extractGoogleDriveFileId(`https://drive.google.com/uc?id=${sampleId}&export=download`),
      sampleId
    );
    assert.equal(extractGoogleDriveFileId(sampleId, false), null);
    assert.equal(extractGoogleDriveFileId(sampleId, true), sampleId);
  });

  it("collects and normalizes photos from primary screenshot field and custom Google Form questions", () => {
    const sampleId1 = "1aBcDeFgHiJkLmNoPqRsTuVwXyZ012345";
    const sampleId2 = "1zYxWvUtSrQpOnMlKjIhGfEdCbA987654";

    const extracted = extractRegistrationFields({
      "Full Name": "Meera Nair",
      Email: "meera@ljiet.edu.in",
      "Upload Photo": [sampleId1],
    });
    assert.equal(extracted.paymentScreenshotUrl, `https://drive.google.com/open?id=${sampleId1}`);

    const media = collectRegistrationMedia({
      payment_screenshot_url: `https://drive.google.com/open?id=${sampleId1}`,
      custom_answers_json: {
        "Payment Screenshot": `https://drive.google.com/file/d/${sampleId2}/view?usp=drivesdk`,
      },
    });
    assert.equal(media.length, 2);
    assert.equal(media[0].thumbnailUrl, `https://drive.google.com/thumbnail?id=${sampleId1}&sz=w1200`);
    assert.equal(media[1].thumbnailUrl, `https://drive.google.com/thumbnail?id=${sampleId2}&sz=w1200`);

    const parsedMulti = parseMediaLinks(
      `https://drive.google.com/open?id=${sampleId1}, https://drive.google.com/open?id=${sampleId2}`
    );
    assert.equal(parsedMulti.length, 2);
  });
});

describe("Anti-Spam Email Drip Scheduler Helpers", () => {
  it("clamps drip intervals, adds bounded jitter, and formats countdown labels", () => {
    assert.equal(clampDripSeconds(0), 0);
    assert.equal(clampDripSeconds(-5), 0);
    assert.equal(clampDripSeconds(30.4), 30);
    assert.equal(clampDripSeconds(9999), 600);

    assert.equal(computeNextDripDelayMs(0, true), 0);
    assert.equal(computeNextDripDelayMs(15, false), 15000);
    assert.equal(computeNextDripDelayMs(15, true, () => 0.5), 16500);
    assert.equal(computeNextDripDelayMs(60, true, () => 0), 60000);

    assert.equal(formatDripCountdown(0), "0s");
    assert.equal(formatDripCountdown(28), "28s");
    assert.equal(formatDripCountdown(60), "1m");
    assert.equal(formatDripCountdown(95), "1m 35s");
  });

  it("tracks persisted Sent, Failed, and Pending certificate mail counts per event", async () => {
    const os = await import("node:os");
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "aws-post-event-"));
    const prevPath = process.env.LOCAL_DB_PATH;
    process.env.LOCAL_DB_PATH = path.join(tmpDir, "db.json");

    try {
      const db = createLocalDbClient();
      const { data: ev } = await db
        .from("events")
        .insert({ title: "CloudCraft", slug: "cloudcraft-test", is_active: true })
        .select("*")
        .single();

      const { data: b1 } = await db
        .from("bookings")
        .insert({
          event_id: ev.id,
          full_name: "Aarav Shah",
          email: "aarav@example.com",
          status: "CONFIRMED",
          payment_status: "VERIFIED",
        })
        .select("*")
        .single();
      const { data: b2 } = await db
        .from("bookings")
        .insert({
          event_id: ev.id,
          full_name: "Diya Mehta",
          email: "diya@example.com",
          status: "CONFIRMED",
          payment_status: "VERIFIED",
        })
        .select("*")
        .single();
      const { data: b3 } = await db
        .from("bookings")
        .insert({
          event_id: ev.id,
          full_name: "Karan Patel",
          email: "karan@example.com",
          status: "CONFIRMED",
          payment_status: "VERIFIED",
        })
        .select("*")
        .single();

      await db.from("passes").insert([
        { booking_id: b1.id, event_id: ev.id, pass_code: "AWS26-C1", status: "ACTIVE", entry_status: "ENTERED" },
        { booking_id: b2.id, event_id: ev.id, pass_code: "AWS26-C2", status: "ACTIVE", entry_status: "ENTERED" },
        { booking_id: b3.id, event_id: ev.id, pass_code: "AWS26-C3", status: "ACTIVE", entry_status: "NOT_ENTERED" },
      ]);

      // Log initial ticket job email (should NOT count as certificate/post-event mail) and post-event mails
      await db.from("email_logs").insert([
        {
          booking_id: b3.id,
          event_id: ev.id,
          email_job_id: "job-ticket-3",
          recipient_email: b3.email,
          status: "SENT",
        },
        {
          booking_id: b1.id,
          event_id: ev.id,
          email_job_id: null,
          recipient_email: b1.email,
          status: "SENT",
        },
        {
          booking_id: b2.id,
          event_id: ev.id,
          email_job_id: null,
          recipient_email: b2.email,
          status: "FAILED",
          error_message: "550 Temporary bounce",
        },
      ]);

      const summary = await getPostEventAttendeeCandidates(db, ev.id);
      assert.equal(summary.verifiedCount, 3);
      assert.equal(summary.checkedInCount, 2);
      assert.equal(summary.sentCount, 1);
      assert.equal(summary.failedCount, 1);
      assert.equal(summary.pendingCount, 2);

      const byEmail = new Map(summary.attendeesList.map((a) => [a.email, a]));
      assert.equal(byEmail.get("aarav@example.com")?.certificateEmailStatus, "SENT");
      assert.equal(byEmail.get("diya@example.com")?.certificateEmailStatus, "FAILED");
      assert.equal(byEmail.get("diya@example.com")?.certificateEmailError, "550 Temporary bounce");
      assert.equal(byEmail.get("karan@example.com")?.certificateEmailStatus, "PENDING");
    } finally {
      if (prevPath !== undefined) process.env.LOCAL_DB_PATH = prevPath;
      else delete process.env.LOCAL_DB_PATH;
    }
  });

  it("bulk-imports volunteers with direct Volunteer tag and keeps regular attendee counts separate", async () => {
    const os = await import("node:os");
    const fs = await import("node:fs");
    const path = await import("node:path");
    const tmpFile = path.join(os.tmpdir(), `aws-volunteers-test-${Date.now()}.json`);
    const prevLocalDemo = process.env.LOCAL_DEMO_DB;
    const prevPath = process.env.LOCAL_DB_PATH;
    const prevSupaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevSupaKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const prevPubKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    process.env.LOCAL_DEMO_DB = "true";
    process.env.LOCAL_DB_PATH = tmpFile;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    try {
      const db = createLocalDbClient(tmpFile);
      const { data: ev } = await db
        .from("events")
        .insert({ title: "CloudCraft", slug: "cloudcraft-vol", is_active: true })
        .select("*")
        .single();

      // 1 regular scanned attendee
      const { data: attBooking } = await db
        .from("bookings")
        .insert({
          event_id: ev.id,
          full_name: "Regular Attendee",
          email: "attendee@example.com",
          pass_category: "Builder Pass",
          status: "CONFIRMED",
          payment_status: "VERIFIED",
        })
        .select("*")
        .single();
      await db.from("passes").insert({
        booking_id: attBooking.id,
        event_id: ev.id,
        pass_code: "AWS26-ATT1",
        status: "ACTIVE",
        entry_status: "ENTERED",
      });

      const pastedCsv = normalizePastedVolunteerListToCsv(
        "Aarav Shah, aarav.vol@ljku.edu.in, Stage Lead\nDiya Mehta, diya.vol@ljku.edu.in, Registration Desk"
      );
      const res = await executeVolunteerBulkImport({
        eventId: ev.id,
        filename: "volunteers.csv",
        csvText: pastedCsv,
        columnMapping: {},
        admin: { adminId: "adm-1", username: "lead_admin", role: "super_admin" },
      });
      assert.equal(res.inserted, 2);
      assert.equal(res.failedRows, 0);

      const summary = await getPostEventAttendeeCandidates(db, ev.id);
      assert.equal(summary.verifiedCount, 1);
      assert.equal(summary.checkedInCount, 1);
      assert.equal(summary.volunteerCount, 2);

      const vols = summary.attendeesList.filter((a) => a.isVolunteer);
      assert.equal(vols.length, 2);
      assert.equal(isVolunteerRecord({ pass_category: "Volunteer" }), true);
      assert.equal(vols.find((v) => v.email === "aarav.vol@ljku.edu.in")?.volunteerRole, "Stage Lead");
    } finally {
      if (prevLocalDemo !== undefined) process.env.LOCAL_DEMO_DB = prevLocalDemo;
      else delete process.env.LOCAL_DEMO_DB;
      if (prevPath !== undefined) process.env.LOCAL_DB_PATH = prevPath;
      else delete process.env.LOCAL_DB_PATH;
      if (prevSupaUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevSupaUrl;
      if (prevSupaKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevSupaKey;
      if (prevPubKey !== undefined) process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevPubKey;
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });
});
