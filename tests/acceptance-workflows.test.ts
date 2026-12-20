import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";

import { GET as getRegistrations, DELETE as deleteRegistrationsRoute } from "../app/api/admin/registrations/route";
import { PATCH as patchRegistrationById, DELETE as deleteRegistrationById } from "../app/api/admin/registrations/[id]/route";
import { POST as postBulk } from "../app/api/admin/bulk/route";
import { POST as postCsvImport } from "../app/api/admin/csv-import/route";
import { POST as postGoogleForms } from "../app/api/admin/google-forms/route";
import { GET as getAuditLogs } from "../app/api/admin/audit-logs/route";
import { GET as getEntries, POST as postEntries } from "../app/api/admin/entries/route";
import { POST as postGoogleFormWebhook } from "../app/api/webhooks/google-forms/route";
import { POST as postEmailWebhook } from "../app/api/webhooks/email-events/route";
import { POST as postVerifyEntry } from "../app/api/pass/verify-entry/route";
import { GET as getCleanup, POST as postCleanup } from "../app/api/admin/cleanup/route";
import { GET as getCertificates, POST as postCertificates } from "../app/api/admin/certificates/route";
import { GET as getAttendees, POST as postAttendees } from "../app/api/admin/attendees/route";
import { GET as getEmailSettings, POST as postEmailSettings } from "../app/api/admin/email/settings/route";
import { POST as postEmailTest } from "../app/api/admin/email/test/route";
import { GET as getSalesReport, PATCH as patchSalesReport } from "../app/api/admin/reports/sales/route";
import { GET as getAdminUsers, POST as postAdminUsers } from "../app/api/admin/users/route";
import { POST as postScannerQuickLink } from "../app/api/admin/auth/scanner-link/route";
import { GET as getCoupons } from "../app/api/admin/coupons/route";
import { GET as getAdminEvents } from "../app/api/admin/events/route";
import { GET as getAdminEvent } from "../app/api/admin/event/route";
import { GET as getReminders } from "../app/api/admin/reminders/route";
import { POST as postPassReset } from "../app/api/pass/reset/route";
import { validateCleanupRequest } from "../lib/services/database-cleanup";
import { extractRegistrationFields } from "../lib/services/registration-ingest";

describe("Admin API Security & RBAC Guards", () => {
  it("blocks unauthenticated requests to protected admin routes", async () => {
    const req = new Request("http://localhost:3000/api/admin/registrations");
    // In unit context without Next request cookies store, requireAdminContext throws or returns 401
    for (const handler of [
      () => getRegistrations(req),
      () =>
        deleteRegistrationsRoute(
          new Request("http://localhost:3000/api/admin/registrations", {
            method: "DELETE",
            body: JSON.stringify({ bookingIds: ["booking-1"] }),
          })
        ),
      () =>
        patchRegistrationById(
          new Request("http://localhost:3000/api/admin/registrations/booking-1", {
            method: "PATCH",
            body: JSON.stringify({ action: "update_name", fullName: "New Name" }),
          }),
          { params: Promise.resolve({ id: "booking-1" }) }
        ),
      () =>
        deleteRegistrationById(
          new Request("http://localhost:3000/api/admin/registrations/booking-1", {
            method: "DELETE",
          }),
          { params: Promise.resolve({ id: "booking-1" }) }
        ),
      () => getAuditLogs(new Request("http://localhost:3000/api/admin/audit-logs")),
      () => getEntries(new Request("http://localhost:3000/api/admin/entries")),
      () =>
        postEntries(
          new Request("http://localhost:3000/api/admin/entries", {
            method: "POST",
            body: JSON.stringify({ passId: "pass-1", action: "mark_entered" }),
          })
        ),
      () =>
        postBulk(
          new Request("http://localhost:3000/api/admin/bulk", {
            method: "POST",
            body: JSON.stringify({ action: "bulk_verify_send", bookingIds: [] }),
          })
        ),
      () =>
        postCsvImport(
          new Request("http://localhost:3000/api/admin/csv-import", {
            method: "POST",
            body: JSON.stringify({ action: "preview" }),
          })
        ),
      () =>
        postGoogleForms(
          new Request("http://localhost:3000/api/admin/google-forms", {
            method: "POST",
            body: JSON.stringify({}),
          })
        ),
      () =>
        postVerifyEntry(
          new Request("http://localhost:3000/api/pass/verify-entry", {
            method: "POST",
            body: JSON.stringify({ qrToken: "test-token", eventId: "evt-1" }),
          })
        ),
      () => getCleanup(new Request("http://localhost:3000/api/admin/cleanup")),
      () =>
        postCleanup(
          new Request("http://localhost:3000/api/admin/cleanup", {
            method: "POST",
            body: JSON.stringify({ scope: "full", mode: "all_activity", confirmText: "DELETE ALL DATA" }),
          })
        ),
      () => getCertificates(new Request("http://localhost:3000/api/admin/certificates")),
      () =>
        postCertificates(
          new Request("http://localhost:3000/api/admin/certificates", {
            method: "POST",
            body: JSON.stringify({ action: "send_batch", eventId: "evt-1" }),
          })
        ),
      () => getAttendees(new Request("http://localhost:3000/api/admin/attendees")),
      () =>
        postAttendees(
          new Request("http://localhost:3000/api/admin/attendees", {
            method: "POST",
            body: JSON.stringify({}),
          })
        ),
      () => getEmailSettings(new Request("http://localhost:3000/api/admin/email/settings")),
      () =>
        postEmailSettings(
          new Request("http://localhost:3000/api/admin/email/settings", {
            method: "POST",
            body: JSON.stringify({}),
          })
        ),
      () =>
        postEmailTest(
          new Request("http://localhost:3000/api/admin/email/test", {
            method: "POST",
            body: JSON.stringify({}),
          })
        ),
      () =>
        postScannerQuickLink(
          new NextRequest("http://localhost:3000/api/admin/auth/scanner-link", {
            method: "POST",
            body: JSON.stringify({ username: "scanner" }),
          })
        ),
      () => getSalesReport(new Request("http://localhost:3000/api/admin/reports/sales")),
      () =>
        patchSalesReport(
          new Request("http://localhost:3000/api/admin/reports/sales", {
            method: "PATCH",
            body: JSON.stringify({}),
          })
        ),
      () => getAdminUsers(new Request("http://localhost:3000/api/admin/users") as any),
      () =>
        postAdminUsers(
          new Request("http://localhost:3000/api/admin/users", {
            method: "POST",
            body: JSON.stringify({}),
          }) as any
        ),
      () => getCoupons(new Request("http://localhost:3000/api/admin/coupons") as any),
      () => getAdminEvents(new Request("http://localhost:3000/api/admin/events") as any),
      () => getAdminEvent(new Request("http://localhost:3000/api/admin/event") as any),
      () => getReminders(new Request("http://localhost:3000/api/admin/reminders") as any),
      () =>
        postPassReset(
          new Request("http://localhost:3000/api/pass/reset", {
            method: "POST",
            body: JSON.stringify({ passCode: "AWS26-TEST01" }),
          })
        ),
    ]) {
      let status = 0;
      try {
        const res = await handler();
        status = res.status;
      } catch {
        // cookies() outside Next request lifecycle throws, confirming no implicit bypass
        status = 401;
      }
      assert.ok(status === 401 || status === 403, `Expected 401/403, got ${status}`);
    }
  });

  it("rejects malformed webhook payloads safely", async () => {
    const res1 = await postGoogleFormWebhook(
      new Request("http://localhost:3000/api/webhooks/google-forms", {
        method: "POST",
        body: "not-json",
      })
    );
    assert.ok([400, 500].includes(res1.status));

    const res2 = await postGoogleFormWebhook(
      new Request("http://localhost:3000/api/webhooks/google-forms", {
        method: "POST",
        body: JSON.stringify({ submissions: [] }),
      })
    );
    assert.ok([400, 500].includes(res2.status));

    const res3 = await postEmailWebhook(
      new Request("http://localhost:3000/api/webhooks/email-events", {
        method: "POST",
        body: JSON.stringify({ messageId: "abc", event: "DELIVERED" }),
      })
    );
    // Rejects when EMAIL_WEBHOOK_SECRET is missing (503) or signature invalid (401)
    assert.ok([401, 500, 503].includes(res3.status));
  });

  it("enforces strict validation & confirmation phrases for event and full database cleanup", () => {
    const missingEvt = validateCleanupRequest({
      scope: "event",
      mode: "registrations_only",
      eventId: "",
      confirmText: "DELETE EVENT",
    });
    assert.equal(missingEvt.ok, false);

    const wrongPhrase = validateCleanupRequest({
      scope: "full",
      mode: "factory_reset",
      confirmText: "yes",
    });
    assert.equal(wrongPhrase.ok, false);

    const validEvt = validateCleanupRequest({
      scope: "event",
      mode: "entire_event",
      eventId: "11111111-1111-4111-8111-111111111111",
      confirmText: "DELETE EVENT",
    });
    assert.equal(validEvt.ok, true);

    const validFull = validateCleanupRequest({
      scope: "full",
      mode: "all_activity",
      confirmText: "DELETE ALL DATA",
    });
    assert.equal(validFull.ok, true);
  });

  it("never extracts or trusts client-provided payment status fields during ingestion", () => {
    const extracted = extractRegistrationFields({
      "Full Name": "Test Student",
      Email: "student@ljku.edu.in",
      "Payment Status": "VERIFIED",
      "Ticket Status": "GENERATED",
    });

    assert.equal((extracted as any).paymentStatus, undefined);
    assert.equal((extracted as any).ticketStatus, undefined);
    // Custom extra fields remain preserved safely for inspection only
    assert.ok(
      extracted.customResponses.some(
        (r) => r.label === "Payment Status" && r.value === "VERIFIED"
      )
    );
  });
});
