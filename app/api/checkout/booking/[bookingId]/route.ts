import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { createClient as createServerAuthClient } from "@/utils/supabase/server";
import { getPaymentProvider } from "@/lib/payments";
import { generatePassCode, generateQrToken } from "@/lib/qr/generate-qr";
import { NO_STORE_HEADERS, revalidateAllEventRoutes } from "@/lib/cache-revalidate";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function authorizeBookingAccess(booking: any, tokenParam: string | null) {
  if (tokenParam && booking.approval_token && tokenParam === booking.approval_token) {
    return true;
  }
  try {
    const authClient = await createServerAuthClient();
    const {
      data: { user },
    } = await authClient.auth.getUser();
    if (user && (booking.user_id === user.id || booking.email?.toLowerCase() === user.email?.toLowerCase())) {
      return true;
    }
  } catch {}
  return false;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ bookingId: string }> }
) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ error: "Database not configured." }, { status: 500 });
    }

    const { bookingId } = await params;
    const { searchParams } = new URL(request.url);
    const token = searchParams.get("token");

    const supabase = createAdminClient();
    const { data: booking, error } = await supabase
      .from("bookings")
      .select("*, events(*), pass_types(*), passes(*)")
      .eq("id", bookingId)
      .maybeSingle();

    if (error || !booking) {
      return NextResponse.json({ error: "Registration not found." }, { status: 404, headers: NO_STORE_HEADERS });
    }

    const authorized = await authorizeBookingAccess(booking, token);
    if (!authorized) {
      return NextResponse.json(
        { error: "Invalid or missing payment authorization token." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const pass = Array.isArray(booking.passes) ? booking.passes[0] : booking.passes;
    const ev = Array.isArray(booking.events) ? booking.events[0] : booking.events;
    const pt = Array.isArray(booking.pass_types) ? booking.pass_types[0] : booking.pass_types;

    return NextResponse.json(
      {
        success: true,
        booking: {
          id: booking.id,
          status: booking.status,
          fullName: booking.full_name,
          enrollmentId: booking.enrollment_id,
          email: booking.email,
          mobileNumber: booking.mobile_number,
          department: booking.department,
          selectedTrack: booking.selected_track || "",
          baseAmount: Number(booking.base_amount ?? booking.amount ?? 0),
          discountAmount: Number(booking.discount_amount ?? 0),
          couponCode: booking.coupon_code || null,
          convenienceFee: Number(booking.convenience_fee ?? 0),
          taxAmount: Number(booking.tax_amount ?? 0),
          taxBreakdown: Array.isArray(booking.tax_breakdown_json) ? booking.tax_breakdown_json : [],
          totalAmount: Number(booking.amount ?? 0),
          eventTitle: ev?.title || "AWS Student Builder Group",
          eventDate: ev?.event_date || "",
          eventTime: ev?.event_time || "",
          venueName: ev?.venue_name || "LJIET Auditorium",
          venueLocation: ev?.venue_location || "Ahmedabad",
          passTypeName: pt?.name || pass?.pass_type_name || "Builder Pass",
          passId: pass?.id || null,
          passCode: pass?.pass_code || null,
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ bookingId: string }> }
) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ error: "Database not configured." }, { status: 500 });
    }

    const { bookingId } = await params;
    const body = await request.json().catch(() => ({}));
    const token = body.token || null;

    const supabase = createAdminClient();
    const { data: booking } = await supabase
      .from("bookings")
      .select("*, events(*), pass_types(*)")
      .eq("id", bookingId)
      .maybeSingle();

    if (!booking) {
      return NextResponse.json({ error: "Registration not found." }, { status: 404 });
    }

    const authorized = await authorizeBookingAccess(booking, token);
    if (!authorized) {
      return NextResponse.json({ error: "Unauthorized checkout link." }, { status: 403 });
    }

    if (booking.status === "CONFIRMED") {
      const { data: pass } = await supabase.from("passes").select("id, pass_code").eq("booking_id", booking.id).maybeSingle();
      return NextResponse.json({
        success: true,
        alreadyConfirmed: true,
        passId: pass?.id,
        passCode: pass?.pass_code,
      });
    }

    if (booking.status === "PENDING_APPROVAL") {
      return NextResponse.json(
        { error: "This registration is still waiting for organizer approval." },
        { status: 400 }
      );
    }

    if (booking.status !== "APPROVED_UNPAID" && booking.status !== "PENDING") {
      return NextResponse.json(
        { error: `Cannot pay for booking with status: ${booking.status}` },
        { status: 400 }
      );
    }

    const ev = Array.isArray(booking.events) ? booking.events[0] : booking.events;
    const pt = Array.isArray(booking.pass_types) ? booking.pass_types[0] : booking.pass_types;
    const payableAmount = Math.max(0, Number(booking.amount ?? 0));

    // Free approved pass edge case
    if (payableAmount === 0) {
      await supabase
        .from("bookings")
        .update({ status: "CONFIRMED", updated_at: new Date().toISOString() })
        .eq("id", booking.id);

      const passCode = generatePassCode();
      const qrToken = generateQrToken();
      const { data: newPass } = await supabase
        .from("passes")
        .insert({
          booking_id: booking.id,
          event_id: booking.event_id,
          event_title: ev?.title || "AWS Student Builder Group",
          pass_code: passCode,
          qr_token: qrToken,
          attendee_name: booking.full_name,
          enrollment_id: booking.enrollment_id,
          pass_type_name: pt?.name || "Approved Pass",
          status: "ACTIVE",
          entry_status: "NOT_ENTERED",
        })
        .select("*")
        .single();

      revalidateAllEventRoutes(ev?.slug);
      return NextResponse.json({
        success: true,
        isFree: true,
        passId: newPass?.id,
        passCode: newPass?.pass_code,
      });
    }

    const paymentProvider = getPaymentProvider();
    const receiptId = `rcpt_${booking.enrollment_id.replace(/[^A-Z0-9]/g, "")}_${Date.now().toString().slice(-6)}`;

    const orderResult = await paymentProvider.createOrder({
      amount: payableAmount,
      currency: "INR",
      receipt: receiptId,
      notes: {
        bookingId: booking.id,
        eventId: booking.event_id || "",
        eventTitle: ev?.title || "AWS Event",
        enrollmentId: booking.enrollment_id,
        studentName: booking.full_name,
        passTypeName: pt?.name || "Approved Pass",
      },
    });

    await supabase.from("payments").insert({
      booking_id: booking.id,
      provider: paymentProvider.name,
      provider_order_id: orderResult.orderId,
      amount: payableAmount,
      currency: "INR",
      status: "CREATED",
      raw_payload: {
        ...(orderResult.rawPayload || {}),
        eventId: booking.event_id || null,
        eventTitle: ev?.title || null,
        passTypeName: pt?.name || "Approved Pass",
        approvedCheckout: true,
      },
    });

    return NextResponse.json({
      success: true,
      isFree: false,
      bookingId: booking.id,
      orderId: orderResult.orderId,
      amount: payableAmount,
      currency: "INR",
      keyId: orderResult.keyId || process.env.RAZORPAY_KEY_ID || "",
      eventId: booking.event_id,
      eventTitle: ev?.title || "AWS Student Builder Group",
      passTypeName: pt?.name || "Approved Pass",
      attendee: {
        fullName: booking.full_name,
        enrollmentId: booking.enrollment_id,
        email: booking.email,
        mobileNumber: booking.mobile_number,
        department: booking.department,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Checkout initialization failed." }, { status: 500 });
  }
}
