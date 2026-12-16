import { createAdminClient } from "@/utils/supabase/admin";
import { generatePassPdf } from "@/lib/pdf/generate-pass-pdf";
import { generateQrToken } from "@/lib/qr/generate-qr";
import { formatEventDate } from "@/lib/event-config";

export interface TicketDesignConfig {
  accentColor?: string;
  secondaryColor?: string;
  organizerBranding?: string;
  bannerSubtitle?: string;
  footerNote?: string;
}

/**
 * Generates an AWS SBG unique Ticket ID (e.g. AWS26-8K4M7X) using crypto randomness.
 */
export function generateUniqueTicketCode(prefix = "AWS26"): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(bytes[i] % chars.length);
  }
  return `${prefix}-${code}`;
}

export async function generatePassPdfForRecord(params: {
  booking: any;
  pass: any;
  event?: any;
  payment?: any;
  verifyBaseUrl?: string;
}): Promise<Buffer> {
  const { booking, pass, event, payment, verifyBaseUrl } = params;
  const eventDateStr = formatEventDate(event?.event_date).passFormat;
  const ticketDesign: TicketDesignConfig | null = event?.ticket_design_json || null;
  const registrationCode =
    booking?.registration_code ||
    `REG-${String(booking?.id || "").replace(/-/g, "").slice(0, 8).toUpperCase()}`;

  const resolvedFood =
    booking?.food_option ||
    payment?.raw_payload?.food_option ||
    payment?.raw_payload?.foodOption ||
    "Not Included";

  const paymentDate = payment?.verified_at || payment?.created_at || booking?.verified_at || booking?.created_at;
  const displayDate = paymentDate ? new Date(paymentDate).toISOString().split("T")[0] : undefined;

  const txnId =
    booking?.upi_transaction_id ||
    payment?.upi_reference ||
    payment?.provider_payment_id ||
    payment?.provider_order_id ||
    `AWS-${pass.pass_code}`;

  return await generatePassPdf({
    passCode: pass.pass_code,
    registrationCode,
    qrToken: pass.qr_token,
    verifyBaseUrl,
    attendeeName: pass.attendee_name || booking?.full_name || "Attendee",
    enrollmentId: pass.enrollment_id || booking?.enrollment_id || registrationCode,
    passTypeName: pass.pass_type_name || booking?.pass_category || "Builder Pass",
    eventTitle: pass.event_title || event?.title || "AWS Student Builder Group",
    eventSubtitle: event?.subtitle || "",
    eventCategory: event?.category || "AWS Event",
    eventDate: eventDateStr,
    eventTime: event?.event_time || "9:00 AM Onwards",
    venueName: event?.venue_name || "LJIET Auditorium",
    venueLocation: event?.venue_location || "Ahmedabad",
    department: booking?.department || "Cloud & DevOps",
    mobileNumber: booking?.mobile_number || "",
    foodOption: resolvedFood,
    selectedTrack: booking?.selected_track || "",
    baseAmount: Number(booking?.base_amount ?? booking?.amount ?? 0),
    discountAmount: Number(booking?.discount_amount ?? 0),
    couponCode: booking?.coupon_code || null,
    convenienceFee: Number(booking?.convenience_fee ?? 0),
    taxAmount: Number(booking?.tax_amount ?? 0),
    taxBreakdown: Array.isArray(booking?.tax_breakdown_json) ? booking.tax_breakdown_json : [],
    paidAmount: Number(booking?.amount ?? 0),
    paymentStatus: booking?.payment_status === "VERIFIED" || booking?.status === "CONFIRMED" ? "Verified" : "Pending",
    paymentDate: displayDate,
    txnId,
    ticketDesign,
  });
}

/**
 * Ensures a single unique ticket exists for a verified registration.
 * Never creates duplicate tickets for the same booking_id.
 */
export async function ensureTicketForBooking(params: {
  supabase: ReturnType<typeof createAdminClient>;
  booking: any;
  event?: any;
  passTypeName?: string;
}): Promise<{ pass: any; created: boolean }> {
  const { supabase, booking, event, passTypeName } = params;

  const { data: existingPass } = await supabase
    .from("passes")
    .select("*")
    .eq("booking_id", booking.id)
    .maybeSingle();

  if (existingPass) {
    if (existingPass.status === "CANCELLED" || existingPass.status === "REVOKED") {
      const { data: reactivated } = await supabase
        .from("passes")
        .update({ status: "ACTIVE", updated_at: new Date().toISOString() })
        .eq("id", existingPass.id)
        .select("*")
        .single();
      return { pass: reactivated || existingPass, created: false };
    }
    return { pass: existingPass, created: false };
  }

  const passCode = generateUniqueTicketCode("AWS26");
  const qrToken = generateQrToken();
  const resolvedTitle = event?.title || "AWS Student Builder Group";
  const resolvedCategory = passTypeName || booking.pass_category || "Builder Pass";

  const { data: insertedPass, error } = await supabase
    .from("passes")
    .insert({
      booking_id: booking.id,
      event_id: booking.event_id || event?.id || null,
      event_title: resolvedTitle,
      pass_code: passCode,
      qr_token: qrToken,
      attendee_name: booking.full_name,
      enrollment_id: booking.enrollment_id || booking.registration_code || passCode,
      pass_type_name: resolvedCategory,
      status: "ACTIVE",
      entry_status: "NOT_ENTERED",
      qr_payload: qrToken,
      last_generated_at: new Date().toISOString(),
    })
    .select("*")
    .single();

  if (error || !insertedPass) {
    // Handle concurrent race on unique booking_id
    const { data: racedPass } = await supabase
      .from("passes")
      .select("*")
      .eq("booking_id", booking.id)
      .maybeSingle();
    if (racedPass) {
      return { pass: racedPass, created: false };
    }
    throw new Error(error?.message || "Failed to generate unique ticket.");
  }

  return { pass: insertedPass, created: true };
}

/**
 * Regenerates the downloadable PDF buffer without modifying pass_code or qr_token.
 */
export async function regeneratePdfForPass(
  passId: string,
  verifyBaseUrl?: string
): Promise<{
  pdfBuffer: Buffer;
  pass: any;
  booking: any;
}> {
  const supabase = createAdminClient();
  const { data: pass, error } = await supabase
    .from("passes")
    .select("*, bookings(*, payments(*))")
    .eq("id", passId)
    .single();

  if (error || !pass) {
    throw new Error("Ticket not found.");
  }

  const booking = (pass as any).bookings;
  const eventId = pass.event_id || booking?.event_id;
  const { data: event } = eventId
    ? await supabase.from("events").select("*").eq("id", eventId).maybeSingle()
    : { data: null };

  const payment = Array.isArray(booking?.payments) ? booking.payments[0] : booking?.payments;
  const pdfBuffer = await generatePassPdfForRecord({
    booking,
    pass,
    event,
    payment,
    verifyBaseUrl,
  });

  // Track regeneration metadata without mutating pass_code or qr_token
  try {
    await supabase
      .from("passes")
      .update({
        regenerated_count: (pass.regenerated_count || 0) + 1,
        last_generated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", pass.id);
  } catch {
    // Graceful if column not yet migrated
  }

  return { pdfBuffer, pass, booking };
}
