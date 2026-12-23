import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import { getEmailProvider } from "@/lib/email";
import { formatEventDate, getEventBySlugOrId } from "@/lib/event-config";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";
import { renderEmailTemplate, renderPostEventEmail } from "@/lib/email/template-engine";
import { getActiveEmailTheme } from "@/lib/email/theme-server";
import { recordAuditLog } from "@/lib/admin/audit";
import { resolveAppBaseUrl } from "@/lib/url";
import {
  generateCertificatePdf,
  resolveBackgroundImageBuffer,
} from "@/lib/pdf/generate-certificate-pdf";
import { getCertificateTemplate } from "@/lib/services/certificate-service";
import type {
  CertificateRecipientData,
  CertificateTemplateConfig,
} from "@/lib/pdf/certificate-types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: NextRequest) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ticketHoldersCount: 0, pastTicketHoldersCount: 0, checkedInHoldersCount: 0 },
      { headers: NO_STORE_HEADERS }
    );
  }

  try {
    const eventId = request.nextUrl.searchParams.get("eventId") || "";
    const supabase = createAdminClient();

    const { data: confirmedRows } = await supabase
      .from("bookings")
      .select("id, email, full_name, pass_category, event_id, passes(id, pass_code, pass_type_name, status, entry_status, entered_at)")
      .eq("status", "CONFIRMED");

    const rows = confirmedRows || [];
    const currentHoldersMap = new Map<string, any>();
    const pastHoldersMap = new Map<string, string>();

    for (const r of rows) {
      const email = String(r.email || "").trim().toLowerCase();
      if (!email) continue;
      if (eventId && r.event_id === eventId) {
        const passList = Array.isArray(r.passes) ? r.passes : r.passes ? [r.passes] : [];
        const activePass = passList.find(
          (p: any) => p && p.status !== "REVOKED" && p.status !== "CANCELLED"
        );
        if (!activePass) continue;
        const isEntered = passList.some((p: any) => p?.entry_status === "ENTERED");
        const existing = currentHoldersMap.get(email);
        if (!existing || (isEntered && existing.entryStatus !== "ENTERED")) {
          currentHoldersMap.set(email, {
            bookingId: r.id,
            fullName: r.full_name || "Builder",
            email,
            passCode: activePass.pass_code,
            passCategory: activePass.pass_type_name || r.pass_category || "Builder Pass",
            entryStatus: isEntered ? ("ENTERED" as const) : ("NOT_ENTERED" as const),
            enteredAt: activePass.entered_at || null,
          });
        }
      } else {
        if (!pastHoldersMap.has(email)) {
          pastHoldersMap.set(email, r.full_name || "Builder");
        }
      }
    }

    for (const email of currentHoldersMap.keys()) {
      pastHoldersMap.delete(email);
    }

    const attendeesList = Array.from(currentHoldersMap.values()).sort((a, b) => {
      if (a.entryStatus !== b.entryStatus) return a.entryStatus === "ENTERED" ? -1 : 1;
      return String(a.fullName || "").localeCompare(String(b.fullName || ""));
    });
    const checkedInCount = attendeesList.filter((a) => a.entryStatus === "ENTERED").length;

    return NextResponse.json(
      {
        ticketHoldersCount: attendeesList.length,
        checkedInHoldersCount: checkedInCount,
        pastTicketHoldersCount: pastHoldersMap.size,
        attendeesList,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;
  const session = auth.ctx;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const {
      type,
      eventId,
      customNote = "",
      audience = "checked_in",
      selectedBookingIds,
      subject = "",
      bodyText = "",
      feedbackUrl = "",
      certificateUrl = "",
      mailStyle = "inherit",
      attachCertificatePdf = false,
      certificateTemplate = null,
      testOnly = false,
      testEmail = "",
      sampleName = "Devansh Joshi",
    } = body;

    if (
      !eventId ||
      (type !== "event_reminder" &&
        type !== "new_event_broadcast" &&
        type !== "post_event_mailer")
    ) {
      return NextResponse.json(
        { error: "Valid eventId and reminder/mailer type are required." },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const ev = await getEventBySlugOrId(eventId);
    if (!ev) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }

    const baseAppUrl = resolveAppBaseUrl(request);

    const eventDateStr = formatEventDate(ev.eventDate).passFormat;
    const venueStr = `${ev.venueName}, ${ev.venueLocation}`;
    const emailProvider = getEmailProvider();
    const cleanNote = typeof customNote === "string" && customNote.trim() ? customNote.trim() : undefined;

    if (type === "event_reminder") {
      const { data: rows } = await supabase
        .from("bookings")
        .select("id, full_name, email, enrollment_id, passes(id, pass_code, pass_type_name, status)")
        .eq("event_id", ev.id)
        .eq("status", "CONFIRMED");

      const deduped = new Map<string, any>();
      for (const r of rows || []) {
        const email = String(r.email || "").trim().toLowerCase();
        if (!email) continue;
        const pass = Array.isArray(r.passes) ? r.passes[0] : r.passes;
        if (!pass || pass.status === "REVOKED" || pass.status === "CANCELLED") continue;
        if (!deduped.has(email)) {
          deduped.set(email, {
            toEmail: email,
            attendeeName: r.full_name || "Attendee",
            enrollmentId: r.enrollment_id || "AWS-BUILDER",
            eventTitle: ev.title,
            passCode: pass.pass_code,
            passType: pass.pass_type_name || "Builder Pass",
            eventDate: eventDateStr,
            eventTime: ev.eventTime,
            venueName: venueStr,
            passUrl: `${baseAppUrl}/pass/${pass.id}`,
            customNote: cleanNote,
          });
        }
      }

      const targets = Array.from(deduped.values());
      if (targets.length === 0) {
        return NextResponse.json(
          { error: "No confirmed ticket holders found for this event." },
          { status: 400 }
        );
      }

      let sentCount = 0;
      let failedCount = 0;
      const chunkSize = 5;
      for (let i = 0; i < targets.length; i += chunkSize) {
        const chunk = targets.slice(i, i + chunkSize);
        const results = await Promise.all(
          chunk.map((item) => emailProvider.sendEventReminderEmail(item))
        );
        for (const r of results) {
          if (r.success) sentCount++;
          else failedCount++;
        }
      }

      return NextResponse.json(
        {
          success: true,
          totalRecipients: targets.length,
          sentCount,
          failedCount,
          message: `Reminder dispatched: ${sentCount} sent, ${failedCount} failed (out of ${targets.length} ticket holders).`,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (type === "post_event_mailer") {
      const wantPdfAttachment = Boolean(attachCertificatePdf);
      const cleanFeedback = String(feedbackUrl || "").trim();
      const cleanCert = String(certificateUrl || "").trim();
      const cleanSelectedIds = Array.isArray(selectedBookingIds)
        ? selectedBookingIds.map((id: unknown) => String(id || "").trim()).filter(Boolean)
        : [];
      const isSelectiveMode = audience === "selective" || cleanSelectedIds.length > 0;
      const onlyCheckedIn = !isSelectiveMode && audience !== "all_verified";

      if (audience === "selective" && cleanSelectedIds.length === 0) {
        return NextResponse.json(
          { error: "Select at least one attendee (or click Send on an individual row)." },
          { status: 400 }
        );
      }

      const targetSubject =
        String(subject || "").trim() ||
        (wantPdfAttachment
          ? "Your Certificate of Participation – {{event_name}}"
          : "Thank You for Attending {{event_name}} – Feedback & Updates");
      const targetBodyText =
        String(bodyText || "").trim() ||
        [
          "Hello {{attendee_name}},",
          "",
          "Thank you for joining us at {{event_name}}! It was great having you at LJIET with AWS Student Builder Group.",
          "",
          "Ticket Reference: {{ticket_id}}",
          "",
          "Regards,",
          "AWS Student Builder Group – LJIET",
        ].join("\n");

      const activeTheme = await getActiveEmailTheme();
      const activeCertTemplate: CertificateTemplateConfig | null = wantPdfAttachment
        ? (certificateTemplate as CertificateTemplateConfig | null) ||
          (await getCertificateTemplate(ev.id))
        : null;

      // Optional single test email (includes Feedback button/link + PDF certificate if checked)
      if (testOnly) {
        const cleanTo = String(testEmail || "").trim();
        if (!cleanTo || !cleanTo.includes("@")) {
          return NextResponse.json(
            { error: "Enter a valid recipient email address for the test send." },
            { status: 400 }
          );
        }

        const sampleRecipient: CertificateRecipientData = {
          attendeeName: String(sampleName || "Devansh Joshi").trim() || "Devansh Joshi",
          eventName: ev.title,
          eventDate: eventDateStr,
          passCategory: "Builder Pass",
          ticketId: "AWS26-TEST01",
          registrationId: "REG26-TEST01",
          department: "Computer Engineering",
          collegeInstitution: "LJIET, Ahmedabad",
        };

        const rendered = renderPostEventEmail({
          subject: targetSubject,
          bodyText: targetBodyText,
          variables: {
            event_name: ev.title,
            attendee_name: sampleRecipient.attendeeName,
            registration_id: sampleRecipient.registrationId,
            ticket_id: sampleRecipient.ticketId,
            pass_category: sampleRecipient.passCategory,
            event_date: eventDateStr,
            event_time: ev.eventTime,
            event_venue: venueStr,
            feedback_url: cleanFeedback,
            certificate_url: cleanCert,
          },
          feedbackUrl: cleanFeedback,
          certificateUrl: cleanCert,
          hasPdfAttachment: wantPdfAttachment,
          badgeText: wantPdfAttachment
            ? "✓ Attended · Certificate & Updates"
            : onlyCheckedIn
            ? "✓ Attended · Thank You"
            : "AWS SBG · Post-Event Update",
          badgeStyle: wantPdfAttachment ? "success" : "info",
          theme: activeTheme,
          mailStyleOverride: mailStyle,
          baseAppUrl,
        });

        const attachments: Array<{ filename: string; content: Buffer; contentType: string }> = [];
        if (wantPdfAttachment && activeCertTemplate) {
          const pdfBuf = await generateCertificatePdf({
            template: activeCertTemplate,
            recipient: sampleRecipient,
          });
          attachments.push({
            filename: "AWS-SBG-Certificate-Preview.pdf",
            content: pdfBuf,
            contentType: "application/pdf",
          });
        }

        const sendRes = await emailProvider.sendTemplatedEmail({
          toEmail: cleanTo,
          subject: `[Test Post-Event] ${rendered.subject}`,
          text: rendered.text,
          html: rendered.html,
          eventId: ev.id,
          attachments,
        });
        if (!sendRes.success) {
          return NextResponse.json(
            { error: sendRes.error || "Failed to send test email." },
            { status: 500 }
          );
        }

        return NextResponse.json(
          {
            success: true,
            message: `Test post-event email sent to ${cleanTo}${
              wantPdfAttachment ? " (with personalized PDF certificate attached)" : ""
            }!`,
          },
          { headers: NO_STORE_HEADERS }
        );
      }

      const { data: rows } = await supabase
        .from("bookings")
        .select(
          "id, full_name, email, enrollment_id, registration_code, department, college_institution, pass_category, amount, passes(id, pass_code, pass_type_name, status, entry_status)"
        )
        .eq("event_id", ev.id)
        .eq("status", "CONFIRMED");

      const selectedIdSet = isSelectiveMode ? new Set(cleanSelectedIds) : null;
      const deduped = new Map<string, any>();

      for (const r of rows || []) {
        const email = String(r.email || "").trim().toLowerCase();
        if (!email) continue;
        if (selectedIdSet && !selectedIdSet.has(String(r.id))) continue;
        const pass = Array.isArray(r.passes) ? r.passes[0] : r.passes;
        if (!pass || pass.status === "REVOKED" || pass.status === "CANCELLED") continue;
        if (onlyCheckedIn && pass.entry_status !== "ENTERED") continue;
        if (!deduped.has(email)) {
          const regId = r.registration_code || r.enrollment_id || pass.pass_code;
          deduped.set(email, {
            bookingId: r.id,
            toEmail: email,
            attendeeName: r.full_name || "Attendee",
            registrationId: regId,
            passId: pass.id,
            passCode: pass.pass_code,
            passCategory: pass.pass_type_name || r.pass_category || "Builder Pass",
            department: r.department || "",
            collegeInstitution: r.college_institution || "LJIET",
          });
        }
      }

      const targets = Array.from(deduped.values());
      if (targets.length === 0) {
        return NextResponse.json(
          {
            error: isSelectiveMode
              ? "None of the selected attendees were found as confirmed pass holders for this event."
              : onlyCheckedIn
                ? "No checked-in (scanned) attendees found yet for this event."
                : "No confirmed ticket holders found for this event.",
          },
          { status: 400 }
        );
      }

      const preparedBackground =
        wantPdfAttachment && activeCertTemplate
          ? await resolveBackgroundImageBuffer(activeCertTemplate)
          : undefined;

      let sentCount = 0;
      let failedCount = 0;
      const sentBookingIds: string[] = [];
      const failedDetails: Array<{ bookingId: string; email: string; error: string }> = [];
      const chunkSize = 5;

      for (let i = 0; i < targets.length; i += chunkSize) {
        const chunk = targets.slice(i, i + chunkSize);
        const results = await Promise.all(
          chunk.map(async (item) => {
            try {
              const rendered = renderPostEventEmail({
                subject: targetSubject,
                bodyText: targetBodyText,
                variables: {
                  event_name: ev.title,
                  attendee_name: item.attendeeName,
                  registration_id: item.registrationId,
                  ticket_id: item.passCode,
                  pass_category: item.passCategory,
                  event_date: eventDateStr,
                  event_time: ev.eventTime,
                  event_venue: venueStr,
                  feedback_url: cleanFeedback,
                  certificate_url: cleanCert,
                },
                feedbackUrl: cleanFeedback,
                certificateUrl: cleanCert,
                hasPdfAttachment: wantPdfAttachment,
                badgeText: wantPdfAttachment
                  ? "✓ Attended · Certificate & Updates"
                  : onlyCheckedIn
                  ? "✓ Attended · Thank You"
                  : "AWS SBG · Post-Event Update",
                badgeStyle: wantPdfAttachment ? "success" : "info",
                theme: activeTheme,
                mailStyleOverride: mailStyle,
                baseAppUrl,
              });

              const attachments: Array<{ filename: string; content: Buffer; contentType: string }> = [];
              if (wantPdfAttachment && activeCertTemplate) {
                const pdfBuf = await generateCertificatePdf({
                  template: activeCertTemplate,
                  recipient: {
                    attendeeName: item.attendeeName,
                    eventName: ev.title,
                    eventDate: eventDateStr,
                    passCategory: item.passCategory,
                    ticketId: item.passCode,
                    registrationId: item.registrationId,
                    department: item.department,
                    collegeInstitution: item.collegeInstitution,
                  },
                  preparedBackground,
                });
                attachments.push({
                  filename: `AWS-SBG-Certificate-${item.passCode}.pdf`,
                  content: pdfBuf,
                  contentType: "application/pdf",
                });
              }

              const sendRes = await emailProvider.sendTemplatedEmail({
                toEmail: item.toEmail,
                subject: rendered.subject,
                text: rendered.text,
                html: rendered.html,
                bookingId: item.bookingId,
                eventId: ev.id,
                passId: item.passId,
                attachments,
              });
              return { item, ...sendRes };
            } catch (err: any) {
              return { item, success: false, error: err?.message || "Failed" };
            }
          })
        );
        for (const res of results) {
          if (res.success) {
            sentCount++;
            sentBookingIds.push(res.item.bookingId);
          } else {
            failedCount++;
            failedDetails.push({
              bookingId: res.item.bookingId,
              email: res.item.toEmail,
              error: res.error || "Send failed",
            });
          }
        }
      }

      await recordAuditLog({
        adminId: session.adminId,
        adminUsername: session.username,
        adminRole: session.role,
        action: "POST_EVENT_MAILER_SENT",
        entityType: "event",
        entityId: ev.id,
        eventId: ev.id,
        details: {
          audience: isSelectiveMode ? "selective" : audience,
          selectedCount: isSelectiveMode ? targets.length : undefined,
          attachCertificatePdf: wantPdfAttachment,
          hasFeedbackUrl: Boolean(cleanFeedback),
          mailStyle,
          totalRecipients: targets.length,
          sentCount,
          failedCount,
        },
      });

      const targetSummary =
        targets.length === 1 && isSelectiveMode
          ? `${targets[0].attendeeName} (${targets[0].toEmail})`
          : `${targets.length} ${
              isSelectiveMode
                ? "selected attendee(s)"
                : onlyCheckedIn
                  ? "checked-in attendees"
                  : "verified holders"
            }`;

      return NextResponse.json(
        {
          success: sentCount > 0 || failedCount === 0,
          totalRecipients: targets.length,
          sentCount,
          failedCount,
          sentBookingIds,
          failedDetails,
          message:
            targets.length === 1 && isSelectiveMode
              ? sentCount === 1
                ? `Email${wantPdfAttachment ? " + personalized PDF certificate" : ""} sent to ${targetSummary}!`
                : `Failed sending to ${targetSummary}: ${failedDetails[0]?.error || "Unknown error"}`
              : `Post-event email${wantPdfAttachment ? " (with personalized PDF certificate)" : ""} sent: ${sentCount} delivered, ${failedCount} failed (out of ${targetSummary}).`,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // type === "new_event_broadcast": unique past ticket holders from other events not yet registered here
    const { data: allConfirmed } = await supabase
      .from("bookings")
      .select("email, full_name, event_id")
      .eq("status", "CONFIRMED");

    const alreadyRegistered = new Set<string>();
    const pastRecipients = new Map<string, string>();

    for (const r of allConfirmed || []) {
      const email = String(r.email || "").trim().toLowerCase();
      if (!email) continue;
      if (r.event_id === ev.id) {
        alreadyRegistered.add(email);
      } else if (!pastRecipients.has(email)) {
        pastRecipients.set(email, r.full_name || "Builder");
      }
    }
    for (const email of alreadyRegistered) {
      pastRecipients.delete(email);
    }

    const targets = Array.from(pastRecipients.entries());
    if (targets.length === 0) {
      return NextResponse.json(
        { error: "No eligible past ticket holders found to invite." },
        { status: 400 }
      );
    }

    const activeOfferTier = ev.passTypes.find((t) => t.activeOffer?.badge || t.earlyBird?.isActive);
    const offerBadge =
      activeOfferTier?.activeOffer?.badge ||
      (activeOfferTier?.earlyBird?.isActive ? "⚡ Early Bird Active" : undefined);
    const priceLabel = ev.lowestPrice === 0 ? "Free RSVP" : `Starting at ₹${ev.lowestPrice}`;
    const eventUrl = `${baseAppUrl}/events/${encodeURIComponent(ev.slug)}`;
    const bookingUrl = `${baseAppUrl}/booking?event=${encodeURIComponent(ev.slug)}`;

    let sentCount = 0;
    let failedCount = 0;
    const chunkSize = 5;
    for (let i = 0; i < targets.length; i += chunkSize) {
      const chunk = targets.slice(i, i + chunkSize);
      const results = await Promise.all(
        chunk.map(([toEmail, recipientName]) =>
          emailProvider.sendNewEventAnnouncementEmail({
            toEmail,
            recipientName,
            eventTitle: ev.title,
            eventCategory: ev.category,
            eventDate: eventDateStr,
            eventTime: ev.eventTime,
            venueName: venueStr,
            priceLabel,
            offerBadge,
            eventUrl,
            bookingUrl,
            customNote: cleanNote,
          })
        )
      );
      for (const r of results) {
        if (r.success) sentCount++;
        else failedCount++;
      }
    }

    return NextResponse.json(
      {
        success: true,
        totalRecipients: targets.length,
        sentCount,
        failedCount,
        message: `New event invite dispatched: ${sentCount} sent, ${failedCount} failed (out of ${targets.length} past ticket holders).`,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Broadcast failed." }, { status: 500 });
  }
}
