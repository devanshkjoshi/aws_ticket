import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import { getEmailProvider } from "@/lib/email";
import { renderEmailTemplate } from "@/lib/email/template-engine";
import { getActiveEmailTheme } from "@/lib/email/theme-server";
import { resolveAppBaseUrl } from "@/lib/url";
import { formatEventDate, getEventBySlugOrId } from "@/lib/event-config";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";
import { recordAuditLog } from "@/lib/admin/audit";
import {
  generateCertificatePdf,
  resolveBackgroundImageBuffer,
} from "@/lib/pdf/generate-certificate-pdf";
import {
  getCertificateTemplate,
  saveCertificateTemplate,
} from "@/lib/services/certificate-service";
import type {
  CertificateRecipientData,
  CertificateTemplateConfig,
} from "@/lib/pdf/certificate-types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const eventId = searchParams.get("eventId") || "DEFAULT";

  try {
    const template = await getCertificateTemplate(eventId);

    if (!isSupabaseConfigured() || !eventId || eventId === "DEFAULT" || eventId === "ALL") {
      return NextResponse.json(
        {
          template,
          checkedInCount: 0,
          verifiedCount: 0,
          checkedInAttendees: [],
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const supabase = createAdminClient();
    const { data: bookings } = await supabase
      .from("bookings")
      .select(
        "id, full_name, email, enrollment_id, registration_code, department, college_institution, pass_category, passes(id, pass_code, pass_type_name, status, entry_status, entered_at)"
      )
      .eq("event_id", eventId)
      .eq("status", "CONFIRMED")
      .order("created_at", { ascending: false });

    const seenVerified = new Map<string, any>();
    let checkedInCount = 0;

    for (const row of bookings || []) {
      const email = String(row.email || "").trim().toLowerCase();
      if (!email) continue;
      const pass = Array.isArray(row.passes) ? row.passes[0] : row.passes;
      if (!pass || pass.status === "REVOKED" || pass.status === "CANCELLED") continue;
      const isEntered = pass.entry_status === "ENTERED";

      const candidate = {
        bookingId: row.id,
        fullName: row.full_name,
        email,
        passCode: pass.pass_code,
        passCategory: pass.pass_type_name || row.pass_category || "Builder Pass",
        registrationId: row.registration_code || row.enrollment_id || pass.pass_code,
        department: row.department || "",
        collegeInstitution: row.college_institution || "LJIET",
        entryStatus: isEntered ? ("ENTERED" as const) : ("NOT_ENTERED" as const),
        enteredAt: pass.entered_at || null,
      };

      const existing = seenVerified.get(email);
      if (!existing || (!existing.enteredAt && isEntered && existing.entryStatus !== "ENTERED")) {
        seenVerified.set(email, candidate);
      }
    }

    const allAttendees = Array.from(seenVerified.values()).sort((a, b) => {
      if (a.entryStatus !== b.entryStatus) return a.entryStatus === "ENTERED" ? -1 : 1;
      return String(a.fullName || "").localeCompare(String(b.fullName || ""));
    });
    const checkedInAttendees = allAttendees.filter((a) => a.entryStatus === "ENTERED");
    checkedInCount = checkedInAttendees.length;

    return NextResponse.json(
      {
        template,
        checkedInCount,
        verifiedCount: allAttendees.length,
        checkedInAttendees,
        attendeesList: allAttendees,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load certificate settings." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const {
      action,
      eventId,
      template: incomingTemplate,
      sampleName,
      testEmail,
      audience = "checked_in",
      subject,
      bodyText,
    } = body;

    if (action === "save") {
      if (!isSupabaseConfigured()) {
        return NextResponse.json({ error: "Database not configured." }, { status: 400 });
      }
      if (!incomingTemplate) {
        return NextResponse.json({ error: "Certificate template data required." }, { status: 400 });
      }
      const saved = await saveCertificateTemplate(
        { ...incomingTemplate, eventId: eventId || incomingTemplate.eventId || "DEFAULT" },
        auth.ctx.username
      );
      void recordAuditLog({
        adminId: auth.ctx.adminId,
        adminUsername: auth.ctx.username,
        adminRole: auth.ctx.role,
        action: "CERTIFICATE_TEMPLATE_SAVED",
        entityType: "certificate_template",
        eventId: saved.eventId !== "DEFAULT" ? saved.eventId : null,
        ipAddress: auth.ctx.ipAddress,
      });
      return NextResponse.json({
        success: true,
        template: saved,
        message: "Certificate layout saved successfully.",
      });
    }

    const ev =
      eventId && eventId !== "DEFAULT" && eventId !== "ALL"
        ? await getEventBySlugOrId(eventId)
        : null;
    const eventTitle = ev?.title || "Netflix N Build — Serverless Streaming on AWS";
    const eventDateStr = ev ? formatEventDate(ev.eventDate).passFormat : "27 Dec 2026";
    const venueStr = ev ? `${ev.venueName}, ${ev.venueLocation}` : "LJIET, Ahmedabad";

    const activeTemplate: CertificateTemplateConfig =
      incomingTemplate || (await getCertificateTemplate(eventId));

    if (action === "preview_pdf") {
      const sampleRecipient: CertificateRecipientData = {
        attendeeName: String(sampleName || "Devansh Joshi").trim() || "Devansh Joshi",
        eventName: eventTitle,
        eventDate: eventDateStr,
        passCategory: "Builder Pass",
        ticketId: "AWS26-SAMPLE",
        registrationId: "REG26-SAMPLE",
        department: "Computer Engineering",
        collegeInstitution: "LJIET, Ahmedabad",
      };
      const pdfBuf = await generateCertificatePdf({
        template: activeTemplate,
        recipient: sampleRecipient,
      });
      return new NextResponse(new Uint8Array(pdfBuf), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'inline; filename="Certificate-Preview.pdf"',
          ...NO_STORE_HEADERS,
        },
      });
    }

    const activeTheme = await getActiveEmailTheme();
    const emailProvider = getEmailProvider();
    const emailSubjectTpl =
      String(subject || activeTemplate.emailSubject || "").trim() ||
      "Your Certificate of Participation – {{event_name}}";
    const emailBodyTpl =
      String(bodyText || activeTemplate.emailBody || "").trim() ||
      "Hello {{attendee_name}},\n\nThank you for attending {{event_name}}! Your participation certificate is attached.\n\nRegards,\nAWS Student Builder Group – LJIET";

    if (action === "send_test") {
      const cleanTo = String(testEmail || "").trim();
      if (!cleanTo || !cleanTo.includes("@")) {
        return NextResponse.json({ error: "Enter a valid recipient email." }, { status: 400 });
      }
      const sampleRecipient: CertificateRecipientData = {
        attendeeName: String(sampleName || "Devansh Joshi").trim() || "Devansh Joshi",
        eventName: eventTitle,
        eventDate: eventDateStr,
        passCategory: "Builder Pass",
        ticketId: "AWS26-TEST01",
        registrationId: "REG26-TEST01",
        department: "Computer Engineering",
        collegeInstitution: "LJIET, Ahmedabad",
      };
      const [pdfBuf, rendered] = await Promise.all([
        generateCertificatePdf({ template: activeTemplate, recipient: sampleRecipient }),
        Promise.resolve(
          renderEmailTemplate({
            subject: emailSubjectTpl,
            bodyText: emailBodyTpl,
            variables: {
              event_name: eventTitle,
              attendee_name: sampleRecipient.attendeeName,
              registration_id: sampleRecipient.registrationId,
              ticket_id: sampleRecipient.ticketId,
              pass_category: sampleRecipient.passCategory,
              event_date: eventDateStr,
              event_venue: venueStr,
            },
            badgeText: "✓ Certificate of Participation",
            badgeStyle: "success",
            theme: { ...activeTheme, showTicketBox: false, showCtaButton: false },
            baseAppUrl: resolveAppBaseUrl(request),
          })
        ),
      ]);

      const sendRes = await emailProvider.sendTemplatedEmail({
        toEmail: cleanTo,
        subject: `[Test Certificate] ${rendered.subject}`,
        text: rendered.text,
        html: rendered.html,
        eventId: ev?.id || null,
        attachments: [
          {
            filename: "AWS-SBG-Certificate-Preview.pdf",
            content: pdfBuf,
            contentType: "application/pdf",
          },
        ],
      });
      if (!sendRes.success) {
        return NextResponse.json({ error: sendRes.error || "Failed to send test certificate." }, { status: 500 });
      }
      return NextResponse.json({
        success: true,
        message: `Sample personalized certificate PDF sent to ${cleanTo}!`,
      });
    }

    if (action === "send_batch") {
      if (!isSupabaseConfigured()) {
        return NextResponse.json({ error: "Database not configured." }, { status: 400 });
      }
      if (!ev) {
        return NextResponse.json({ error: "Please select a valid target event." }, { status: 400 });
      }

      const supabase = createAdminClient();
      const { data: rows } = await supabase
        .from("bookings")
        .select(
          "id, full_name, email, enrollment_id, registration_code, department, college_institution, pass_category, passes(id, pass_code, pass_type_name, status, entry_status)"
        )
        .eq("event_id", ev.id)
        .eq("status", "CONFIRMED");

      const onlyCheckedIn = audience !== "all_verified";
      const targetsMap = new Map<string, any>();

      for (const r of rows || []) {
        const email = String(r.email || "").trim().toLowerCase();
        if (!email) continue;
        const pass = Array.isArray(r.passes) ? r.passes[0] : r.passes;
        if (!pass || pass.status === "REVOKED" || pass.status === "CANCELLED") continue;
        if (onlyCheckedIn && pass.entry_status !== "ENTERED") continue;
        if (!targetsMap.has(email)) {
          targetsMap.set(email, {
            bookingId: r.id,
            toEmail: email,
            passId: pass.id,
            recipient: {
              attendeeName: r.full_name || "Attendee",
              eventName: ev.title,
              eventDate: eventDateStr,
              passCategory: pass.pass_type_name || r.pass_category || "Builder Pass",
              ticketId: pass.pass_code,
              registrationId: r.registration_code || rowRegId(r.enrollment_id, pass.pass_code),
              department: r.department || "",
              collegeInstitution: r.college_institution || "LJIET",
            } satisfies CertificateRecipientData,
          });
        }
      }

      const targets = Array.from(targetsMap.values());
      if (targets.length === 0) {
        return NextResponse.json(
          {
            error: onlyCheckedIn
              ? "No scanned / checked-in attendees found yet for this event."
              : "No verified ticket holders found for this event.",
          },
          { status: 400 }
        );
      }

      // Decode background image ONCE for blazing-fast batch certificate generation
      const preparedBackground = await resolveBackgroundImageBuffer(activeTemplate);

      let sentCount = 0;
      let failedCount = 0;
      const chunkSize = 5;

      for (let i = 0; i < targets.length; i += chunkSize) {
        const chunk = targets.slice(i, i + chunkSize);
        const results = await Promise.all(
          chunk.map(async (item) => {
            try {
              const pdfBuffer = await generateCertificatePdf({
                template: activeTemplate,
                recipient: item.recipient,
                preparedBackground,
              });
              const rendered = renderEmailTemplate({
                subject: emailSubjectTpl,
                bodyText: emailBodyTpl,
                variables: {
                  event_name: ev.title,
                  attendee_name: item.recipient.attendeeName,
                  registration_id: item.recipient.registrationId,
                  ticket_id: item.recipient.ticketId,
                  pass_category: item.recipient.passCategory,
                  event_date: eventDateStr,
                  event_venue: venueStr,
                },
                badgeText: "✓ Certificate of Participation",
                badgeStyle: "success",
                theme: { ...activeTheme, showTicketBox: false, showCtaButton: false },
                baseAppUrl: resolveAppBaseUrl(request),
              });
              return await emailProvider.sendTemplatedEmail({
                toEmail: item.toEmail,
                subject: rendered.subject,
                text: rendered.text,
                html: rendered.html,
                bookingId: item.bookingId,
                eventId: ev.id,
                passId: item.passId,
                attachments: [
                  {
                    filename: `AWS-SBG-Certificate-${item.recipient.ticketId}.pdf`,
                    content: pdfBuffer,
                    contentType: "application/pdf",
                  },
                ],
              });
            } catch (err: any) {
              return { success: false, error: err?.message || "Generation error" };
            }
          })
        );
        for (const r of results) {
          if (r.success) sentCount++;
          else failedCount++;
        }
      }

      void recordAuditLog({
        adminId: auth.ctx.adminId,
        adminUsername: auth.ctx.username,
        adminRole: auth.ctx.role,
        action: "CERTIFICATES_BATCH_SENT",
        entityType: "event",
        entityId: ev.id,
        eventId: ev.id,
        details: {
          audience,
          totalRecipients: targets.length,
          sentCount,
          failedCount,
        },
        ipAddress: auth.ctx.ipAddress,
      });

      return NextResponse.json({
        success: true,
        totalRecipients: targets.length,
        sentCount,
        failedCount,
        message: `Personalized PDF certificates dispatched: ${sentCount} sent, ${failedCount} failed (out of ${targets.length} ${onlyCheckedIn ? "scanned attendees" : "verified holders"}).`,
      });
    }

    return NextResponse.json({ error: "Unsupported certificate action." }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Certificate processing failed." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

function rowRegId(enrollmentId?: string | null, passCode?: string): string {
  return enrollmentId && enrollmentId.trim() ? enrollmentId.trim() : passCode || "";
}
