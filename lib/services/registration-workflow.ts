import crypto from "crypto";
import { createAdminClient } from "@/utils/supabase/admin";
import { getEmailProvider } from "@/lib/email";
import {
  DEFAULT_TICKET_CONFIRMATION_TEMPLATE,
  DEFAULT_PAYMENT_REJECTED_TEMPLATE,
  DEFAULT_CLARIFICATION_TEMPLATE,
  renderEmailTemplate,
  type EmailTemplateVariables,
} from "@/lib/email/template-engine";
import { formatEventDate } from "@/lib/event-config";
import { recordAuditLog } from "@/lib/admin/audit";
import { generateUniqueTicketCode } from "./ticket-service";
import {
  ensureTicketForBooking,
  generatePassPdfForRecord,
} from "./ticket-service";
import { generateQrToken } from "@/lib/qr/generate-qr";
import { getOrLoadCache } from "@/lib/cache/ttl-cache";
import { getActiveEmailTheme } from "@/lib/email/theme-server";

export interface AdminActor {
  adminId?: string | null;
  username: string;
  role: string;
  ipAddress?: string;
}

export interface VerifyAndSendResult {
  success: boolean;
  bookingId: string;
  verified: boolean;
  ticketGenerated: boolean;
  ticketCreatedNow: boolean;
  emailSent: boolean;
  emailQueued?: boolean;
  alreadySentSkipped?: boolean;
  pass?: any;
  emailJobId?: string | null;
  messageId?: string;
  error?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function computeNextRetryIso(attemptCount: number, baseSeconds = 60): string {
  const delaySec = Math.min(3600, baseSeconds * Math.pow(2, Math.max(0, attemptCount - 1)));
  return new Date(Date.now() + delaySec * 1000).toISOString();
}

async function resolveEvent(supabase: ReturnType<typeof createAdminClient>, eventId?: string | null) {
  if (eventId) {
    const { data } = await supabase.from("events").select("*").eq("id", eventId).maybeSingle();
    if (data) return data;
  }
  const { data: firstEv } = await supabase
    .from("events")
    .select("*")
    .order("is_featured", { ascending: false })
    .order("event_date", { ascending: true })
    .limit(1)
    .maybeSingle();
  return firstEv || null;
}

async function resolveEmailTemplate(
  supabase: ReturnType<typeof createAdminClient>,
  params: {
    eventId?: string | null;
    templateId?: string | null;
    templateKey: "TICKET_CONFIRMED" | "PAYMENT_REJECTED" | "CLARIFICATION_REQUEST";
    eventDefaultTemplateId?: string | null;
  }
): Promise<{ id: string | null; subject: string; body_text: string; body_html?: string | null }> {
  const { eventId, templateId, templateKey, eventDefaultTemplateId } = params;
  const cacheKey = `email-template:${templateKey}:${templateId || ""}:${eventDefaultTemplateId || ""}:${eventId || ""}`;

  return getOrLoadCache(cacheKey, 60_000, async () => {
    try {
      if (templateId) {
        const { data } = await supabase
          .from("email_templates")
          .select("*")
          .eq("id", templateId)
          .eq("is_active", true)
          .maybeSingle();
        if (data) return data;
      }

      if (templateKey === "TICKET_CONFIRMED" && eventDefaultTemplateId) {
        const { data } = await supabase
          .from("email_templates")
          .select("*")
          .eq("id", eventDefaultTemplateId)
          .eq("is_active", true)
          .maybeSingle();
        if (data) return data;
      }

      if (eventId) {
        const { data: evTpl } = await supabase
          .from("email_templates")
          .select("*")
          .eq("event_id", eventId)
          .eq("template_key", templateKey)
          .eq("is_active", true)
          .order("is_default", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (evTpl) return evTpl;
      }

      const { data: globalTpl } = await supabase
        .from("email_templates")
        .select("*")
        .is("event_id", null)
        .eq("template_key", templateKey)
        .eq("is_active", true)
        .order("is_default", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (globalTpl) return globalTpl;
    } catch {
      // Graceful fallback if email_templates table is not yet migrated
    }

    if (templateKey === "PAYMENT_REJECTED") {
      return { id: null, ...DEFAULT_PAYMENT_REJECTED_TEMPLATE };
    }
    if (templateKey === "CLARIFICATION_REQUEST") {
      return { id: null, ...DEFAULT_CLARIFICATION_TEMPLATE };
    }
    return { id: null, ...DEFAULT_TICKET_CONFIRMATION_TEMPLATE };
  });
}

function buildTemplateVariables(params: {
  booking: any;
  pass?: any;
  event?: any;
  baseAppUrl: string;
  rejectionReason?: string;
  clarificationNote?: string;
}): EmailTemplateVariables {
  const { booking, pass, event, baseAppUrl, rejectionReason, clarificationNote } = params;
  const registrationId =
    booking.registration_code ||
    booking.enrollment_id ||
    `REG-${String(booking.id).slice(0, 8).toUpperCase()}`;

  const venueParts = [event?.venue_name || "LJIET Auditorium", event?.venue_location || "Ahmedabad"]
    .filter(Boolean)
    .join(", ");

  return {
    event_name: event?.title || pass?.event_title || "AWS Student Builder Group Event",
    attendee_name: booking.full_name || "Attendee",
    registration_id: registrationId,
    ticket_id: pass?.pass_code || "",
    pass_category: pass?.pass_type_name || booking.pass_category || "Builder Pass",
    event_date: formatEventDate(event?.event_date).passFormat,
    event_time: event?.event_time || "9:00 AM Onwards",
    event_venue: venueParts,
    payment_amount: `INR ${Number(booking.amount || 0).toFixed(2)}`,
    upi_transaction_id: booking.upi_transaction_id || "N/A",
    pass_url: pass?.id ? `${baseAppUrl.replace(/\/+$/, "")}/pass/${pass.id}` : "",
    rejection_reason: rejectionReason || "Payment reference could not be verified.",
    clarification_note: clarificationNote || "Please share your UPI transaction reference.",
  };
}

async function dispatchVerifiedTicketEmail(params: {
  supabase: ReturnType<typeof createAdminClient>;
  booking: any;
  passRecord: any;
  event: any;
  template: { id: string | null; subject: string; body_text: string; body_html?: string | null };
  admin: AdminActor;
  safeAdminId: string | null;
  bookingId: string;
  emailJobId: string | null;
  attemptNumber: number;
  baseAppUrl: string;
  forceResend: boolean;
  ticketCreatedNow: boolean;
}): Promise<VerifyAndSendResult> {
  const {
    supabase,
    booking,
    passRecord,
    event,
    template,
    admin,
    safeAdminId,
    bookingId,
    emailJobId,
    attemptNumber,
    baseAppUrl,
    forceResend,
    ticketCreatedNow,
  } = params;

  try {
    const payment = Array.isArray(booking.payments) ? booking.payments[0] : booking.payments;
    const [pdfBuffer, activeTheme] = await Promise.all([
      generatePassPdfForRecord({
        booking: { ...booking, payment_status: "VERIFIED", status: "CONFIRMED" },
        pass: passRecord,
        event,
        payment,
        verifyBaseUrl: baseAppUrl,
      }),
      getActiveEmailTheme(),
    ]);

    const variables = buildTemplateVariables({
      booking,
      pass: passRecord,
      event,
      baseAppUrl,
    });

    const rendered = renderEmailTemplate({
      subject: template.subject,
      bodyText: template.body_text,
      bodyHtml: template.body_html,
      variables,
      badgeText: activeTheme.defaultBadgeText || "✓ PAYMENT VERIFIED · TICKET CONFIRMED",
      badgeStyle: "success",
      theme: activeTheme,
      baseAppUrl,
    });

    const emailRes = await getEmailProvider().sendTemplatedEmail({
      toEmail: booking.email,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      bookingId,
      eventId: booking.event_id || event?.id || null,
      passId: passRecord.id,
      emailJobId,
      attemptNumber,
      attachments: [
        {
          filename: `AWS-SBG-LJIET-${passRecord.pass_code}.pdf`,
          content: pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    });

    const finishedIso = new Date().toISOString();

    if (emailRes.success) {
      await Promise.all([
        emailJobId
          ? supabase
              .from("email_jobs")
              .update({
                status: "SENT",
                sent_at: finishedIso,
                provider_message_id: emailRes.messageId || null,
                provider_response: emailRes.providerResponse || null,
                last_error: null,
                next_retry_at: null,
                updated_at: finishedIso,
              })
              .eq("id", emailJobId)
          : Promise.resolve(),
        supabase
          .from("bookings")
          .update({ email_status: "SENT", updated_at: finishedIso })
          .eq("id", bookingId),
      ]);

      void recordAuditLog({
        adminId: safeAdminId,
        adminUsername: admin.username,
        adminRole: admin.role,
        action: forceResend ? "EMAIL_RESENT" : "EMAIL_SENT",
        entityType: "email_job",
        entityId: emailJobId || bookingId,
        eventId: booking.event_id,
        afterState: { recipient: booking.email, messageId: emailRes.messageId, ticket_id: passRecord.pass_code },
        ipAddress: admin.ipAddress,
      });

      return {
        success: true,
        bookingId,
        verified: true,
        ticketGenerated: true,
        ticketCreatedNow,
        emailSent: true,
        pass: passRecord,
        emailJobId,
        messageId: emailRes.messageId,
      };
    } else {
      const errMsg = emailRes.error || "Email delivery failed.";
      await Promise.all([
        emailJobId
          ? supabase
              .from("email_jobs")
              .update({
                status: "FAILED",
                last_error: errMsg,
                provider_response: emailRes.providerResponse || null,
                next_retry_at: computeNextRetryIso(attemptNumber),
                updated_at: finishedIso,
              })
              .eq("id", emailJobId)
          : Promise.resolve(),
        supabase
          .from("bookings")
          .update({ email_status: "FAILED", updated_at: finishedIso })
          .eq("id", bookingId),
      ]);

      void recordAuditLog({
        adminId: safeAdminId,
        adminUsername: admin.username,
        adminRole: admin.role,
        action: "EMAIL_FAILED",
        entityType: "email_job",
        entityId: emailJobId || bookingId,
        eventId: booking.event_id,
        details: { recipient: booking.email, error: errMsg, attemptNumber },
        ipAddress: admin.ipAddress,
      });

      return {
        success: false,
        bookingId,
        verified: true,
        ticketGenerated: true,
        ticketCreatedNow,
        emailSent: false,
        pass: passRecord,
        emailJobId,
        error: errMsg,
      };
    }
  } catch (err: any) {
    const errMsg = err?.message || "PDF/Email processing error.";
    const finishedIso = new Date().toISOString();

    await Promise.all([
      emailJobId
        ? supabase
            .from("email_jobs")
            .update({
              status: "FAILED",
              last_error: errMsg,
              next_retry_at: computeNextRetryIso(attemptNumber),
              updated_at: finishedIso,
            })
            .eq("id", emailJobId)
        : Promise.resolve(),
      supabase
        .from("bookings")
        .update({ email_status: "FAILED", updated_at: finishedIso })
        .eq("id", bookingId),
    ]);

    return {
      success: false,
      bookingId,
      verified: true,
      ticketGenerated: true,
      ticketCreatedNow,
      emailSent: false,
      pass: passRecord,
      emailJobId,
      error: errMsg,
    };
  }
}

/**
 * Core Workflow: Verify Payment -> Issue Unique Ticket -> Generate PDF -> Send Email.
 * Supports immediate synchronous confirmation or non-blocking background email dispatch
 * (`backgroundEmail: true` + `scheduleBackground`).
 */
export async function verifyAndSendTicket(params: {
  bookingId: string;
  admin: AdminActor;
  baseAppUrl?: string;
  templateId?: string | null;
  forceResend?: boolean;
  batchId?: string | null;
  backgroundEmail?: boolean;
  scheduleBackground?: (task: () => Promise<void>) => void;
}): Promise<VerifyAndSendResult> {
  const {
    bookingId,
    admin,
    baseAppUrl = process.env.NEXT_PUBLIC_APP_URL || "https://aws-sbg-ljiet.vercel.app",
    templateId,
    forceResend = false,
    batchId = null,
    backgroundEmail = false,
    scheduleBackground,
  } = params;

  const supabase = createAdminClient();
  const safeAdminId = admin.adminId && UUID_RE.test(admin.adminId) ? admin.adminId : null;

  // 1. Fetch booking with joined event, pass_type, passes, payments in ONE query
  const { data: booking, error: fetchErr } = await supabase
    .from("bookings")
    .select("*, events(*), pass_types(id, name), passes(*), payments(*)")
    .eq("id", bookingId)
    .single();

  if (fetchErr || !booking) {
    return {
      success: false,
      bookingId,
      verified: false,
      ticketGenerated: false,
      ticketCreatedNow: false,
      emailSent: false,
      error: "Registration not found.",
    };
  }

  if (booking.payment_status === "REJECTED") {
    return {
      success: false,
      bookingId,
      verified: false,
      ticketGenerated: false,
      ticketCreatedNow: false,
      emailSent: false,
      error: "Rejected registrations cannot be verified without reopening first.",
    };
  }

  const event = (booking as any).events || (await resolveEvent(supabase, booking.event_id));
  const ptRow = (booking as any).pass_types;
  const passCategoryName = ptRow?.name || booking.pass_category || "Builder Pass";

  const nowIso = new Date().toISOString();
  let passRecord: any = Array.isArray(booking.passes) ? booking.passes[0] : booking.passes;
  let ticketCreatedNow = false;

  // 2 & 3 & 4. Atomically verify payment + issue single unique ticket + pre-resolve template IN PARALLEL
  const candidatePassCode = generateUniqueTicketCode("AWS26");
  const candidateQrToken = generateQrToken();
  const eventTitle = event?.title || "AWS Student Builder Group";

  const [{ data: rpcRes, error: rpcErr }, prefetchedTemplate] = await Promise.all([
    supabase.rpc("verify_payment_and_issue_ticket" as any, {
      p_booking_id: bookingId,
      p_admin_id: safeAdminId,
      p_admin_username: admin.username,
      p_pass_code: candidatePassCode,
      p_qr_token: candidateQrToken,
      p_event_title: eventTitle,
      p_pass_type_name: passCategoryName,
    }),
    resolveEmailTemplate(supabase, {
      eventId: booking.event_id,
      templateId,
      templateKey: "TICKET_CONFIRMED",
      eventDefaultTemplateId: event?.default_email_template_id,
    }),
  ]);

  if (!rpcErr && rpcRes?.success) {
    ticketCreatedNow = Boolean(rpcRes.ticket_created);
    passRecord = {
      ...(passRecord && passRecord.id === rpcRes.pass_id ? passRecord : {}),
      id: rpcRes.pass_id,
      booking_id: bookingId,
      event_id: booking.event_id || event?.id || null,
      event_title: eventTitle,
      pass_code: rpcRes.pass_code,
      qr_token: rpcRes.qr_token,
      attendee_name: booking.full_name,
      enrollment_id: booking.enrollment_id || booking.registration_code || rpcRes.pass_code,
      pass_type_name: passCategoryName,
      status: "ACTIVE",
      entry_status: passRecord?.entry_status || "NOT_ENTERED",
    };
  } else {
    // Graceful Node.js fallback if RPC is not yet migrated in DB
    const updateBookingPayload: Record<string, any> = {
      status: "CONFIRMED",
      payment_status: "VERIFIED",
      verified_by: booking.verified_by || safeAdminId,
      verified_by_name: booking.verified_by_name || admin.username,
      verified_at: booking.verified_at || nowIso,
      updated_at: nowIso,
    };

    const { error: updErr } = await supabase
      .from("bookings")
      .update(updateBookingPayload)
      .eq("id", bookingId);

    if (updErr) {
      await supabase
        .from("bookings")
        .update({ status: "CONFIRMED", updated_at: nowIso })
        .eq("id", bookingId);
    }

    const ensured = await ensureTicketForBooking({
      supabase,
      booking,
      event,
      passTypeName: passCategoryName,
    });
    passRecord = ensured.pass;
    ticketCreatedNow = ensured.created;

    await supabase
      .from("bookings")
      .update({ ticket_status: "GENERATED", updated_at: nowIso })
      .eq("id", bookingId);

    // Update or create payment verification record
    const existingPayments = Array.isArray(booking.payments)
      ? booking.payments
      : booking.payments
        ? [booking.payments]
        : [];
    if (existingPayments.length > 0) {
      await supabase
        .from("payments")
        .update({
          status: "SUCCESS",
          verification_status: "VERIFIED",
          verified_by: admin.username,
          verified_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", existingPayments[0].id);
    } else {
      await supabase.from("payments").insert({
        booking_id: bookingId,
        provider: booking.upi_transaction_id ? "upi_manual" : "manual_admin",
        provider_order_id: `MANUAL_${bookingId.replace(/-/g, "").slice(0, 12)}`,
        provider_payment_id: booking.upi_transaction_id || `VERIFIED_${Date.now()}`,
        amount: Number(booking.amount || 0),
        currency: "INR",
        status: "SUCCESS",
        verification_status: "VERIFIED",
        verified_by: admin.username,
        verified_at: nowIso,
        upi_reference: booking.upi_transaction_id || null,
      });
    }
  }

  // Record audit trail in parallel (don't add sequential latency)
  void Promise.all([
    recordAuditLog({
      adminId: safeAdminId,
      adminUsername: admin.username,
      adminRole: admin.role,
      action: "PAYMENT_VERIFIED",
      entityType: "registration",
      entityId: bookingId,
      eventId: booking.event_id,
      beforeState: { payment_status: booking.payment_status || booking.status },
      afterState: { payment_status: "VERIFIED", pass_code: passRecord?.pass_code },
      ipAddress: admin.ipAddress,
    }),
    ticketCreatedNow && passRecord
      ? recordAuditLog({
          adminId: safeAdminId,
          adminUsername: admin.username,
          adminRole: admin.role,
          action: "TICKET_GENERATED",
          entityType: "ticket",
          entityId: passRecord.id,
          eventId: booking.event_id,
          afterState: { pass_code: passRecord.pass_code, booking_id: bookingId },
          ipAddress: admin.ipAddress,
        })
      : Promise.resolve(),
  ]);

  if (!passRecord) {
    return {
      success: false,
      bookingId,
      verified: true,
      ticketGenerated: false,
      ticketCreatedNow: false,
      emailSent: false,
      error: "Payment verified, but ticket creation failed.",
    };
  }

  // 5. Idempotency check for initial confirmation email
  const confirmIdempotencyKey = forceResend
    ? `resend:${bookingId}:${passRecord.id}:${crypto.randomUUID()}`
    : `confirm:${bookingId}:${passRecord.id}`;

  let emailJobId: string | null = null;
  let attemptNumber = 1;

  try {
    const { data: existingJob } = await supabase
      .from("email_jobs")
      .select("*")
      .eq("idempotency_key", confirmIdempotencyKey)
      .maybeSingle();

    if (existingJob) {
      if ((existingJob.status === "SENT" || existingJob.status === "DELIVERED") && !forceResend) {
        return {
          success: true,
          bookingId,
          verified: true,
          ticketGenerated: true,
          ticketCreatedNow,
          emailSent: true,
          alreadySentSkipped: true,
          pass: passRecord,
          emailJobId: existingJob.id,
        };
      }
      if (existingJob.status === "PROCESSING") {
        return {
          success: true,
          bookingId,
          verified: true,
          ticketGenerated: true,
          ticketCreatedNow,
          emailSent: false,
          alreadySentSkipped: true,
          pass: passRecord,
          emailJobId: existingJob.id,
          error: "Email delivery is already in progress.",
        };
      }
      emailJobId = existingJob.id;
      attemptNumber = (existingJob.attempt_count || 0) + 1;
      await supabase
        .from("email_jobs")
        .update({
          status: "PROCESSING",
          attempt_count: attemptNumber,
          last_attempt_at: new Date().toISOString(),
          batch_id: batchId || existingJob.batch_id,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingJob.id);
    } else {
      const { data: newJob } = await supabase
        .from("email_jobs")
        .insert({
          batch_id: batchId,
          booking_id: bookingId,
          pass_id: passRecord.id,
          event_id: booking.event_id || event?.id || null,
          template_id: templateId || null,
          recipient_email: booking.email,
          idempotency_key: confirmIdempotencyKey,
          status: "PROCESSING",
          attempt_count: 1,
          last_attempt_at: new Date().toISOString(),
          triggered_by: admin.username,
        })
        .select("*")
        .single();
      emailJobId = newJob?.id || null;
    }
  } catch {
    // Graceful if email_jobs table not yet migrated
  }

  // 6. Generate downloadable PDF ticket & dispatch SMTP either in background or inline
  if (backgroundEmail && scheduleBackground) {
    await supabase
      .from("bookings")
      .update({ email_status: "PROCESSING", updated_at: new Date().toISOString() })
      .eq("id", bookingId);

    scheduleBackground(async () => {
      await dispatchVerifiedTicketEmail({
        supabase,
        booking,
        passRecord,
        event,
        template: prefetchedTemplate,
        admin,
        safeAdminId,
        bookingId,
        emailJobId,
        attemptNumber,
        baseAppUrl,
        forceResend,
        ticketCreatedNow,
      });
    });

    return {
      success: true,
      bookingId,
      verified: true,
      ticketGenerated: true,
      ticketCreatedNow,
      emailSent: false,
      emailQueued: true,
      pass: passRecord,
      emailJobId,
    };
  }

  return dispatchVerifiedTicketEmail({
    supabase,
    booking,
    passRecord,
    event,
    template: prefetchedTemplate,
    admin,
    safeAdminId,
    bookingId,
    emailJobId,
    attemptNumber,
    baseAppUrl,
    forceResend,
    ticketCreatedNow,
  });
}

export async function rejectPayment(params: {
  bookingId: string;
  admin: AdminActor;
  reason?: string;
  sendNotification?: boolean;
  baseAppUrl?: string;
}): Promise<{ success: boolean; emailSent: boolean; error?: string }> {
  const { bookingId, admin, reason, sendNotification = false, baseAppUrl = "" } = params;
  const supabase = createAdminClient();
  const safeAdminId = admin.adminId && UUID_RE.test(admin.adminId) ? admin.adminId : null;

  const { data: booking, error } = await supabase
    .from("bookings")
    .select("*, passes(*)")
    .eq("id", bookingId)
    .single();

  if (error || !booking) {
    return { success: false, emailSent: false, error: "Registration not found." };
  }

  const nowIso = new Date().toISOString();
  const cleanReason = reason?.trim() || "Payment could not be verified against our transaction records.";

  await supabase
    .from("bookings")
    .update({
      status: "CANCELLED",
      payment_status: "REJECTED",
      rejected_by: admin.username,
      rejected_at: nowIso,
      rejection_reason: cleanReason,
      ticket_status: booking.ticket_status === "GENERATED" ? "REVOKED" : "NOT_GENERATED",
      updated_at: nowIso,
    })
    .eq("id", bookingId);

  await supabase
    .from("payments")
    .update({
      status: "FAILED",
      verification_status: "REJECTED",
      verified_by: admin.username,
      verified_at: nowIso,
      updated_at: nowIso,
    })
    .eq("booking_id", bookingId);

  const existingPass = Array.isArray(booking.passes) ? booking.passes[0] : booking.passes;
  if (existingPass) {
    await supabase
      .from("passes")
      .update({ status: "REVOKED", updated_at: nowIso })
      .eq("id", existingPass.id);
  }

  try {
    await supabase.from("registration_notes").insert({
      booking_id: bookingId,
      admin_username: admin.username,
      admin_role: admin.role,
      note_type: "REJECTION",
      note: cleanReason,
    });
  } catch {}

  let emailSent = false;
  if (sendNotification && booking.email) {
    const [event, tpl, activeTheme] = await Promise.all([
      resolveEvent(supabase, booking.event_id),
      resolveEmailTemplate(supabase, {
        eventId: booking.event_id,
        templateKey: "PAYMENT_REJECTED",
      }),
      getActiveEmailTheme(),
    ]);
    const vars = buildTemplateVariables({
      booking,
      event,
      baseAppUrl,
      rejectionReason: cleanReason,
    });
    const rendered = renderEmailTemplate({
      subject: tpl.subject,
      bodyText: tpl.body_text,
      bodyHtml: tpl.body_html,
      variables: vars,
      badgeText: "Payment Verification Failed",
      badgeStyle: "danger",
      theme: activeTheme,
      baseAppUrl,
    });
    const res = await getEmailProvider().sendTemplatedEmail({
      toEmail: booking.email,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      bookingId,
      eventId: booking.event_id,
    });
    emailSent = res.success;
  }

  await recordAuditLog({
    adminId: safeAdminId,
    adminUsername: admin.username,
    adminRole: admin.role,
    action: "PAYMENT_REJECTED",
    entityType: "registration",
    entityId: bookingId,
    eventId: booking.event_id,
    beforeState: { payment_status: booking.payment_status },
    afterState: { payment_status: "REJECTED", reason: cleanReason },
    ipAddress: admin.ipAddress,
  });

  return { success: true, emailSent };
}

export async function requestClarification(params: {
  bookingId: string;
  admin: AdminActor;
  note: string;
  sendNotification?: boolean;
  baseAppUrl?: string;
}): Promise<{ success: boolean; emailSent: boolean; error?: string }> {
  const { bookingId, admin, note, sendNotification = true, baseAppUrl = "" } = params;
  const supabase = createAdminClient();
  const safeAdminId = admin.adminId && UUID_RE.test(admin.adminId) ? admin.adminId : null;

  const cleanNote = note.trim();
  if (!cleanNote) {
    return { success: false, emailSent: false, error: "Clarification message is required." };
  }

  const { data: booking, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .single();

  if (error || !booking) {
    return { success: false, emailSent: false, error: "Registration not found." };
  }

  const nowIso = new Date().toISOString();
  await supabase
    .from("bookings")
    .update({
      payment_status: "CLARIFICATION_REQUESTED",
      clarification_note: cleanNote,
      clarification_requested_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", bookingId);

  try {
    await supabase.from("registration_notes").insert({
      booking_id: bookingId,
      admin_username: admin.username,
      admin_role: admin.role,
      note_type: "CLARIFICATION_REQUEST",
      note: cleanNote,
    });
  } catch {}

  let emailSent = false;
  if (sendNotification && booking.email) {
    const [event, tpl, activeTheme] = await Promise.all([
      resolveEvent(supabase, booking.event_id),
      resolveEmailTemplate(supabase, {
        eventId: booking.event_id,
        templateKey: "CLARIFICATION_REQUEST",
      }),
      getActiveEmailTheme(),
    ]);
    const vars = buildTemplateVariables({
      booking,
      event,
      baseAppUrl,
      clarificationNote: cleanNote,
    });
    const rendered = renderEmailTemplate({
      subject: tpl.subject,
      bodyText: tpl.body_text,
      bodyHtml: tpl.body_html,
      variables: vars,
      badgeText: "Clarification Requested",
      badgeStyle: "warning",
      theme: activeTheme,
      baseAppUrl,
    });
    const res = await getEmailProvider().sendTemplatedEmail({
      toEmail: booking.email,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      bookingId,
      eventId: booking.event_id,
    });
    emailSent = res.success;
  }

  await recordAuditLog({
    adminId: safeAdminId,
    adminUsername: admin.username,
    adminRole: admin.role,
    action: "CLARIFICATION_REQUESTED",
    entityType: "registration",
    entityId: bookingId,
    eventId: booking.event_id,
    details: { note: cleanNote, emailSent },
    ipAddress: admin.ipAddress,
  });

  return { success: true, emailSent };
}

export async function addInternalNote(params: {
  bookingId: string;
  admin: AdminActor;
  note: string;
}): Promise<{ success: boolean; error?: string }> {
  const { bookingId, admin, note } = params;
  const cleanNote = note.trim();
  if (!cleanNote) return { success: false, error: "Note cannot be empty." };

  const supabase = createAdminClient();
  const safeAdminId = admin.adminId && UUID_RE.test(admin.adminId) ? admin.adminId : null;

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, event_id, internal_notes")
    .eq("id", bookingId)
    .single();

  if (!booking) return { success: false, error: "Registration not found." };

  try {
    await supabase.from("registration_notes").insert({
      booking_id: bookingId,
      admin_username: admin.username,
      admin_role: admin.role,
      note_type: "INTERNAL_NOTE",
      note: cleanNote,
    });
  } catch {}

  const timestampLabel = new Date().toISOString().slice(0, 16).replace("T", " ");
  const appended = `[${timestampLabel} · ${admin.username}] ${cleanNote}`;
  const updatedNotes = booking.internal_notes
    ? `${appended}\n${booking.internal_notes}`
    : appended;

  await supabase
    .from("bookings")
    .update({ internal_notes: updatedNotes, updated_at: new Date().toISOString() })
    .eq("id", bookingId);

  await recordAuditLog({
    adminId: safeAdminId,
    adminUsername: admin.username,
    adminRole: admin.role,
    action: "INTERNAL_NOTE_ADDED",
    entityType: "registration",
    entityId: bookingId,
    eventId: booking.event_id,
    details: { note: cleanNote },
    ipAddress: admin.ipAddress,
  });

  return { success: true };
}

/**
 * Retries a failed email job WITHOUT creating duplicate tickets.
 */
export async function retryEmailForBookingOrJob(params: {
  jobId?: string | null;
  bookingId?: string | null;
  admin: AdminActor;
  baseAppUrl?: string;
  ignoreBackoff?: boolean;
}): Promise<VerifyAndSendResult> {
  const { jobId, bookingId, admin, baseAppUrl, ignoreBackoff = true } = params;
  const supabase = createAdminClient();

  let targetBookingId = bookingId || null;
  let existingJob: any = null;

  if (jobId) {
    const { data } = await supabase.from("email_jobs").select("*").eq("id", jobId).maybeSingle();
    existingJob = data;
    if (data) targetBookingId = data.booking_id;
  } else if (targetBookingId) {
    const { data } = await supabase
      .from("email_jobs")
      .select("*")
      .eq("booking_id", targetBookingId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    existingJob = data;
  }

  if (!targetBookingId) {
    return {
      success: false,
      bookingId: "",
      verified: false,
      ticketGenerated: false,
      ticketCreatedNow: false,
      emailSent: false,
      error: "No matching registration or email job found.",
    };
  }

  if (existingJob && !ignoreBackoff) {
    if (existingJob.attempt_count >= (existingJob.max_attempts || 5)) {
      return {
        success: false,
        bookingId: targetBookingId,
        verified: true,
        ticketGenerated: true,
        ticketCreatedNow: false,
        emailSent: false,
        emailJobId: existingJob.id,
        error: "Maximum retry attempts reached.",
      };
    }
    if (existingJob.next_retry_at && new Date(existingJob.next_retry_at).getTime() > Date.now()) {
      return {
        success: false,
        bookingId: targetBookingId,
        verified: true,
        ticketGenerated: true,
        ticketCreatedNow: false,
        emailSent: false,
        emailJobId: existingJob.id,
        error: `Waiting for exponential backoff until ${existingJob.next_retry_at}.`,
      };
    }
  }

  // Ensure booking is already verified and simply re-run send (never duplicates pass!)
  return await verifyAndSendTicket({
    bookingId: targetBookingId,
    admin,
    baseAppUrl,
    templateId: existingJob?.template_id || null,
    forceResend: true,
  });
}

/**
 * Validates and normalizes an attendee name entered by an admin.
 */
export function normalizeAttendeeDisplayName(rawName: unknown): {
  valid: boolean;
  cleanName: string;
  error?: string;
} {
  const cleanName = String(rawName ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleanName.length < 2) {
    return { valid: false, cleanName, error: "Attendee name must be at least 2 characters." };
  }
  if (cleanName.length > 120) {
    return { valid: false, cleanName, error: "Attendee name must be 120 characters or less." };
  }
  return { valid: true, cleanName };
}

/**
 * Quickly updates an attendee's name across both the booking record and any issued QR passes,
 * keeping tickets, certificates, scanner, live entries ledger, and emails in sync.
 */
export async function updateAttendeeName(params: {
  bookingId?: string | null;
  passId?: string | null;
  fullName: string;
  admin: AdminActor;
}): Promise<{
  success: boolean;
  bookingId?: string;
  fullName?: string;
  error?: string;
}> {
  const check = normalizeAttendeeDisplayName(params.fullName);
  if (!check.valid) {
    return { success: false, error: check.error };
  }

  const supabase = createAdminClient();
  const safeAdminId = params.admin.adminId && UUID_RE.test(params.admin.adminId) ? params.admin.adminId : null;
  const nowIso = new Date().toISOString();

  let targetBookingId = params.bookingId ? String(params.bookingId).trim() : "";
  let existingPass: any = null;

  if (!targetBookingId && params.passId) {
    const { data: passRow } = await supabase
      .from("passes")
      .select("id, booking_id, event_id, attendee_name, pass_code")
      .eq("id", String(params.passId).trim())
      .maybeSingle();
    existingPass = passRow;
    if (passRow?.booking_id) {
      targetBookingId = passRow.booking_id;
    }
  }

  if (!targetBookingId && !existingPass) {
    return { success: false, error: "Matching booking or pass not found." };
  }

  let previousName = existingPass?.attendee_name || "";
  let eventId: string | null = existingPass?.event_id || null;

  if (targetBookingId) {
    const { data: bookingRow, error: bookingFetchErr } = await supabase
      .from("bookings")
      .select("id, full_name, event_id")
      .eq("id", targetBookingId)
      .maybeSingle();

    if (bookingFetchErr || !bookingRow) {
      return { success: false, error: "Registration not found." };
    }

    previousName = bookingRow.full_name || previousName;
    eventId = bookingRow.event_id || eventId;

    const { error: updBookingErr } = await supabase
      .from("bookings")
      .update({ full_name: check.cleanName, updated_at: nowIso })
      .eq("id", targetBookingId);

    if (updBookingErr) {
      return { success: false, error: updBookingErr.message || "Failed to update attendee name." };
    }

    const { error: updPassesErr } = await supabase
      .from("passes")
      .update({ attendee_name: check.cleanName, updated_at: nowIso })
      .eq("booking_id", targetBookingId);

    if (updPassesErr) {
      return { success: false, error: updPassesErr.message || "Failed to sync pass attendee name." };
    }
  } else if (existingPass) {
    const { error: updPassErr } = await supabase
      .from("passes")
      .update({ attendee_name: check.cleanName, updated_at: nowIso })
      .eq("id", existingPass.id);

    if (updPassErr) {
      return { success: false, error: updPassErr.message || "Failed to update pass name." };
    }
  }

  await recordAuditLog({
    adminId: safeAdminId,
    adminUsername: params.admin.username,
    adminRole: params.admin.role,
    action: "ATTENDEE_NAME_UPDATED",
    entityType: targetBookingId ? "registration" : "pass",
    entityId: targetBookingId || existingPass?.id || "",
    eventId,
    beforeState: { full_name: previousName },
    afterState: { full_name: check.cleanName },
    details: {
      previousName,
      newName: check.cleanName,
      passId: params.passId || existingPass?.id || null,
    },
    ipAddress: params.admin.ipAddress,
  });

  return {
    success: true,
    bookingId: targetBookingId || undefined,
    fullName: check.cleanName,
  };
}

/**
 * Permanently deletes one or more attendee registrations (or a standalone pass)
 * along with all linked passes, entry logs, payments, notes, responses, and email jobs,
 * while adjusting pass_types.sold_count for confirmed deletions and recording an audit log.
 */
export async function deleteRegistrations(params: {
  bookingIds?: string[];
  passId?: string | null;
  admin: AdminActor;
}): Promise<{
  success: boolean;
  deletedCount: number;
  deletedIds: string[];
  message?: string;
  error?: string;
}> {
  const supabase = createAdminClient();
  const safeAdminId = params.admin.adminId && UUID_RE.test(params.admin.adminId) ? params.admin.adminId : null;
  const nowIso = new Date().toISOString();

  let candidateIds = Array.isArray(params.bookingIds)
    ? [...new Set(params.bookingIds.map((id) => String(id || "").trim()).filter(Boolean))].slice(0, 100)
    : [];

  let standalonePass: any = null;
  if (candidateIds.length === 0 && params.passId) {
    const cleanPassId = String(params.passId).trim();
    const { data: passRow } = await supabase
      .from("passes")
      .select("id, booking_id, event_id, attendee_name, pass_code")
      .eq("id", cleanPassId)
      .maybeSingle();

    if (!passRow) {
      return { success: false, deletedCount: 0, deletedIds: [], error: "Pass not found." };
    }
    if (passRow.booking_id) {
      candidateIds = [passRow.booking_id];
    } else {
      standalonePass = passRow;
    }
  }

  // Handle orphaned pass with no booking row
  if (standalonePass) {
    try {
      await supabase.from("entry_logs").delete().eq("pass_id", standalonePass.id);
    } catch {}
    await supabase.from("passes").delete().eq("id", standalonePass.id);

    await recordAuditLog({
      adminId: safeAdminId,
      adminUsername: params.admin.username,
      adminRole: params.admin.role,
      action: "ATTENDEE_DELETED",
      entityType: "pass",
      entityId: standalonePass.id,
      eventId: standalonePass.event_id,
      beforeState: {
        attendee_name: standalonePass.attendee_name,
        pass_code: standalonePass.pass_code,
      },
      ipAddress: params.admin.ipAddress,
    });

    return {
      success: true,
      deletedCount: 1,
      deletedIds: [standalonePass.id],
      message: `Pass for ${standalonePass.attendee_name || standalonePass.pass_code} deleted.`,
    };
  }

  if (candidateIds.length === 0) {
    return { success: false, deletedCount: 0, deletedIds: [], error: "No attendee IDs selected for deletion." };
  }

  const { data: targetBookings, error: fetchErr } = await supabase
    .from("bookings")
    .select("id, event_id, full_name, email, registration_code, enrollment_id, status, pass_type_id, num_passes")
    .in("id", candidateIds);

  if (fetchErr || !targetBookings || targetBookings.length === 0) {
    return { success: false, deletedCount: 0, deletedIds: [], error: "Attendee registration(s) not found." };
  }

  const validIds = targetBookings.map((b) => b.id);

  const { data: passes } = await supabase
    .from("passes")
    .select("id")
    .in("booking_id", validIds);
  const passIds = (passes || []).map((p) => p.id);

  // Clean up linked child tables safely before deleting parent booking
  if (passIds.length > 0) {
    try {
      await supabase.from("entry_logs").delete().in("pass_id", passIds);
    } catch {}
    try {
      await supabase.from("email_logs").delete().in("pass_id", passIds);
    } catch {}
  }

  for (const childTable of ["email_logs", "email_jobs", "registration_notes", "registration_responses", "payments", "passes"]) {
    try {
      await supabase.from(childTable).delete().in("booking_id", validIds);
    } catch {}
  }

  const { error: delErr } = await supabase.from("bookings").delete().in("id", validIds);
  if (delErr) {
    return {
      success: false,
      deletedCount: 0,
      deletedIds: [],
      error: delErr.message || "Failed to delete registration(s).",
    };
  }

  // Reclaim pass capacity on pass_types for confirmed bookings
  const tierDecrements = new Map<string, number>();
  for (const b of targetBookings) {
    if (b.status === "CONFIRMED" && b.pass_type_id) {
      const qty = Math.max(1, Number(b.num_passes || 1));
      tierDecrements.set(b.pass_type_id, (tierDecrements.get(b.pass_type_id) || 0) + qty);
    }
  }
  for (const [passTypeId, decrement] of tierDecrements.entries()) {
    const { data: pt } = await supabase
      .from("pass_types")
      .select("id, sold_count")
      .eq("id", passTypeId)
      .maybeSingle();
    if (pt && (pt.sold_count || 0) > 0) {
      await supabase
        .from("pass_types")
        .update({
          sold_count: Math.max(0, Number(pt.sold_count || 0) - decrement),
          updated_at: nowIso,
        })
        .eq("id", pt.id);
    }
  }

  const first = targetBookings[0];
  await recordAuditLog({
    adminId: safeAdminId,
    adminUsername: params.admin.username,
    adminRole: params.admin.role,
    action: "ATTENDEE_DELETED",
    entityType: "registration",
    entityId: validIds.length === 1 ? first.id : "bulk",
    eventId: first.event_id,
    beforeState:
      validIds.length === 1
        ? {
            full_name: first.full_name,
            email: first.email,
            registration_code: first.registration_code,
            enrollment_id: first.enrollment_id,
          }
        : {
            deletedCount: validIds.length,
            sampleNames: targetBookings.slice(0, 5).map((b) => b.full_name),
          },
    details: { deletedCount: validIds.length, bookingIds: validIds },
    ipAddress: params.admin.ipAddress,
  });

  const label =
    targetBookings.length === 1
      ? targetBookings[0].full_name
      : `${targetBookings.length} attendees`;

  return {
    success: true,
    deletedCount: validIds.length,
    deletedIds: validIds,
    message: `Deleted ${label} permanently.`,
  };
}
