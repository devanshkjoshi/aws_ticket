import { createAdminClient } from "@/utils/supabase/admin";
import { getEmailProvider } from "@/lib/email";
import { formatEventDate } from "@/lib/event-config";
import { ensureTicketForBooking, generatePassPdfForRecord } from "@/lib/services/ticket-service";

export interface FulfillPaymentInput {
  supabase: ReturnType<typeof createAdminClient>;
  paymentRecord: any;
  booking: any;
  paymentId: string;
  providerSignature?: string | null;
  rawPayload?: unknown;
  baseAppUrl: string;
}

/**
 * Atomically transitions a payment to SUCCESS, updates booking & sales counters once,
 * ensures a unique pass exists, and returns everything needed for background email dispatch.
 */
export async function claimAndFulfillVerifiedPayment(input: FulfillPaymentInput): Promise<{
  alreadyProcessed: boolean;
  pass: any;
  targetEvent: any;
}> {
  const {
    supabase,
    paymentRecord,
    booking,
    paymentId,
    providerSignature,
    rawPayload,
    baseAppUrl,
  } = input;

  const nowIso = new Date().toISOString();
  const paymentUpdate: Record<string, any> = {
    status: "SUCCESS",
    provider_payment_id: paymentId || paymentRecord.provider_payment_id,
    updated_at: nowIso,
  };
  if (providerSignature) paymentUpdate.provider_signature = providerSignature;
  if (rawPayload !== undefined) paymentUpdate.raw_payload = rawPayload;

  // Atomic transition guard prevents verify & webhook routes from double-counting or double-emailing
  const { data: claimedPayment } = await supabase
    .from("payments")
    .update(paymentUpdate)
    .eq("id", paymentRecord.id)
    .neq("status", "SUCCESS")
    .select("id")
    .maybeSingle();

  const metaPayload = (paymentRecord as any).raw_payload || {};
  const dynamicPassTypeName = metaPayload.passTypeName || booking.pass_category || "Builder Pass";

  let targetEvent: any = null;
  if (booking.event_id) {
    const { data: evRow } = await supabase
      .from("events")
      .select("*")
      .eq("id", booking.event_id)
      .maybeSingle();
    targetEvent = evRow;
  }

  if (!claimedPayment) {
    const { pass: existingPass } = await ensureTicketForBooking({
      supabase,
      booking,
      event: targetEvent,
      passTypeName: dynamicPassTypeName,
    });
    return { alreadyProcessed: true, pass: existingPass, targetEvent };
  }

  await supabase
    .from("bookings")
    .update({
      status: "CONFIRMED",
      payment_status: "VERIFIED",
      ticket_status: "GENERATED",
      updated_at: nowIso,
    })
    .eq("id", booking.id);

  if (booking.coupon_code) {
    const { data: cp } = await supabase
      .from("discount_coupons")
      .select("id, used_count")
      .ilike("code", booking.coupon_code)
      .limit(1)
      .maybeSingle();
    if (cp?.id) {
      await supabase
        .from("discount_coupons")
        .update({ used_count: (cp.used_count || 0) + 1 })
        .eq("id", cp.id)
        .eq("used_count", cp.used_count || 0);
    }
  }

  if (booking.pass_type_id) {
    const { data: pt } = await supabase
      .from("pass_types")
      .select("sold_count, early_bird_claimed")
      .eq("id", booking.pass_type_id)
      .maybeSingle();
    if (pt) {
      await supabase
        .from("pass_types")
        .update({
          sold_count: (pt.sold_count || 0) + 1,
          early_bird_claimed: metaPayload.isEarlyBird
            ? (pt.early_bird_claimed || 0) + 1
            : (pt.early_bird_claimed || 0),
          updated_at: nowIso,
        })
        .eq("id", booking.pass_type_id);
    }
  }

  const { pass } = await ensureTicketForBooking({
    supabase,
    booking,
    event: targetEvent,
    passTypeName: dynamicPassTypeName,
  });

  if (!pass) {
    throw new Error("Could not generate or retrieve your pass.");
  }

  // Trigger PDF & email in the caller's background hook using shared ticket-service helper
  return { alreadyProcessed: false, pass, targetEvent };
}

export async function dispatchVerifiedPassEmail(input: {
  supabase: ReturnType<typeof createAdminClient>;
  booking: any;
  pass: any;
  paymentRecord: any;
  targetEvent: any;
  paymentId: string;
  baseAppUrl: string;
}): Promise<void> {
  const { supabase, booking, pass, paymentRecord, targetEvent, paymentId, baseAppUrl } = input;
  const eventInfo =
    targetEvent ||
    (await supabase.from("event_settings").select("*").limit(1).maybeSingle()).data;
  const eventDateStr = formatEventDate(eventInfo?.event_date).passFormat;

  const pdfBuffer = await generatePassPdfForRecord({
    booking: { ...booking, status: "CONFIRMED", payment_status: "VERIFIED" },
    pass,
    event: targetEvent || eventInfo,
    payment: { ...paymentRecord, provider_payment_id: paymentId },
    verifyBaseUrl: baseAppUrl,
  });

  const emailProvider = getEmailProvider();
  const res = await emailProvider.sendPassEmail({
    toEmail: booking.email,
    attendeeName: pass.attendee_name,
    enrollmentId: pass.enrollment_id,
    passCode: pass.pass_code,
    passType: pass.pass_type_name,
    eventTitle: targetEvent?.title || eventInfo?.event_name || "AWS Student Builder Group",
    eventDate: eventDateStr,
    eventTime: eventInfo?.event_time || "9:00 AM Onwards",
    venueName: `${eventInfo?.venue_name || "LJIET Auditorium"}, ${eventInfo?.venue_location || "Ahmedabad"}`,
    passUrl: `${baseAppUrl.replace(/\/+$/, "")}/pass/${pass.id}`,
    pdfBuffer,
    pdfFileName: `AWS-SBG-LJIET-${pass.pass_code}.pdf`,
  });

  await supabase
    .from("bookings")
    .update({
      email_status: res.success ? "SENT" : "FAILED",
      updated_at: new Date().toISOString(),
    })
    .eq("id", booking.id);
}
