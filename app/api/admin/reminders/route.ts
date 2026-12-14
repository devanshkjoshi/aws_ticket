import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { getAdminSession, ADMIN_COOKIE_NAME } from "@/lib/admin/auth";
import { getEmailProvider } from "@/lib/email";
import { formatEventDate, getEventBySlugOrId } from "@/lib/event-config";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";
import { renderEmailTemplate } from "@/lib/email/template-engine";
import { getActiveEmailTheme } from "@/lib/email/theme-server";
import { recordAuditLog } from "@/lib/admin/audit";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function requireOrganizerSession() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const session = await getAdminSession(sessionCookie);
  if (!session || session.role !== "organizer") {
    return null;
  }
  return session;
}

export async function GET(request: NextRequest) {
  const session = await requireOrganizerSession();
  if (!session) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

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
      .select("email, full_name, event_id, passes(id, pass_code, entry_status)")
      .eq("status", "CONFIRMED");

    const rows = confirmedRows || [];
    const currentHolders = new Set<string>();
    const checkedInHolders = new Set<string>();
    const pastHoldersMap = new Map<string, string>();

    for (const r of rows) {
      const email = String(r.email || "").trim().toLowerCase();
      if (!email) continue;
      if (eventId && r.event_id === eventId) {
        currentHolders.add(email);
        const passList = Array.isArray(r.passes) ? r.passes : r.passes ? [r.passes] : [];
        if (passList.some((p: any) => p?.entry_status === "ENTERED")) {
          checkedInHolders.add(email);
        }
      } else {
        if (!pastHoldersMap.has(email)) {
          pastHoldersMap.set(email, r.full_name || "Builder");
        }
      }
    }

    for (const email of currentHolders) {
      pastHoldersMap.delete(email);
    }

    return NextResponse.json(
      {
        ticketHoldersCount: currentHolders.size,
        checkedInHoldersCount: checkedInHolders.size,
        pastTicketHoldersCount: pastHoldersMap.size,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await requireOrganizerSession();
  if (!session) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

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
      subject = "",
      bodyText = "",
      feedbackUrl = "",
      certificateUrl = "",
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

    const reqOrigin = request.headers.get("origin");
    const baseAppUrl = (
      reqOrigin && !reqOrigin.includes("undefined")
        ? reqOrigin
        : process.env.NEXT_PUBLIC_APP_URL || "https://aws-sbg-ljiet.vercel.app"
    ).replace(/\/+$/, "");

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
      const targetSubject =
        String(subject || "").trim() ||
        `Thank You for Attending {{event_name}} – Feedback & Certificate`;
      const targetBodyText =
        String(bodyText || "").trim() ||
        [
          "Hello {{attendee_name}},",
          "",
          "Thank you for joining us at {{event_name}}! It was great having you at LJIET with AWS Student Builder Group.",
          "",
          "{{feedback_url}}",
          "{{certificate_url}}",
          "",
          "Ticket Reference: {{ticket_id}}",
          "",
          "Regards,",
          "AWS Student Builder Group – LJIET",
        ].join("\n");

      const { data: rows } = await supabase
        .from("bookings")
        .select(
          "id, full_name, email, enrollment_id, registration_code, pass_category, amount, passes(id, pass_code, pass_type_name, status, entry_status)"
        )
        .eq("event_id", ev.id)
        .eq("status", "CONFIRMED");

      const onlyCheckedIn = audience !== "all_verified";
      const deduped = new Map<string, any>();

      for (const r of rows || []) {
        const email = String(r.email || "").trim().toLowerCase();
        if (!email) continue;
        const pass = Array.isArray(r.passes) ? r.passes[0] : r.passes;
        if (!pass || pass.status === "REVOKED" || pass.status === "CANCELLED") continue;
        if (onlyCheckedIn && pass.entry_status !== "ENTERED") continue;
        if (!deduped.has(email)) {
          deduped.set(email, {
            bookingId: r.id,
            toEmail: email,
            attendeeName: r.full_name || "Attendee",
            registrationId: r.registration_code || r.enrollment_id || pass.pass_code,
            passId: pass.id,
            passCode: pass.pass_code,
            passCategory: pass.pass_type_name || r.pass_category || "Builder Pass",
          });
        }
      }

      const targets = Array.from(deduped.values());
      if (targets.length === 0) {
        return NextResponse.json(
          {
            error: onlyCheckedIn
              ? "No checked-in (scanned) attendees found yet for this event."
              : "No confirmed ticket holders found for this event.",
          },
          { status: 400 }
        );
      }

      const cleanFeedback = String(feedbackUrl || "").trim();
      const cleanCert = String(certificateUrl || "").trim();
      const primaryActionUrl = cleanCert || cleanFeedback || undefined;
      const primaryActionLabel = cleanCert
        ? "Access Participation Certificate →"
        : cleanFeedback
        ? "Submit Quick Event Feedback →"
        : undefined;

      const activeTheme = await getActiveEmailTheme();

      let sentCount = 0;
      let failedCount = 0;
      const chunkSize = 5;

      for (let i = 0; i < targets.length; i += chunkSize) {
        const chunk = targets.slice(i, i + chunkSize);
        const results = await Promise.all(
          chunk.map((item) => {
            const rendered = renderEmailTemplate({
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
              badgeText: onlyCheckedIn ? "✓ Attended · Thank You" : "AWS SBG · Post-Event Update",
              badgeStyle: "info",
              ctaUrl: primaryActionUrl,
              ctaLabel: primaryActionLabel,
              theme: activeTheme,
            });

            return emailProvider.sendTemplatedEmail({
              toEmail: item.toEmail,
              subject: rendered.subject,
              text: rendered.text,
              html: rendered.html,
              bookingId: item.bookingId,
              eventId: ev.id,
              passId: item.passId,
            });
          })
        );
        for (const res of results) {
          if (res.success) sentCount++;
          else failedCount++;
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
          audience,
          totalRecipients: targets.length,
          sentCount,
          failedCount,
        },
      });

      return NextResponse.json(
        {
          success: true,
          totalRecipients: targets.length,
          sentCount,
          failedCount,
          message: `Post-event email sent: ${sentCount} delivered, ${failedCount} failed (out of ${targets.length} ${onlyCheckedIn ? "checked-in attendees" : "verified holders"}).`,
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
