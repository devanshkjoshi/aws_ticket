import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { formatEventDate } from "@/lib/event-config";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ passId: string }> }
) {
  try {
    const { passId } = await params;

    if (!passId) {
      return NextResponse.json({ error: "Pass ID required" }, { status: 400 });
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
    }

    const supabase = createAdminClient();

    // Query by UUID id, 64-char qr_token, or human-readable pass_code
    let query = supabase.from("passes").select("*, bookings(*, payments(*))");
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(passId);
    const isQrToken = /^[0-9a-f]{64}$/i.test(passId);
    if (isUuid) {
      query = query.eq("id", passId);
    } else if (isQrToken) {
      query = query.eq("qr_token", passId);
    } else {
      query = query.eq("pass_code", passId);
    }

    const { data: pass, error } = await query.maybeSingle();

    if (error || !pass) {
      return NextResponse.json({ error: "Pass not found" }, { status: 404 });
    }

    const { data: eventRow } = pass.event_id
      ? await supabase.from("events").select("*").eq("id", pass.event_id).maybeSingle()
      : { data: null };

    const { data: eventSettings } = !eventRow
      ? await supabase.from("event_settings").select("*").limit(1).maybeSingle()
      : { data: null };

    const evInfo = eventRow || eventSettings;
    const eventDateStr = formatEventDate(evInfo?.event_date).passFormat;

    const booking = (pass as any).bookings;
    const payment = Array.isArray(booking?.payments) ? booking.payments[0] : booking?.payments;
    const resolvedFoodOption =
      booking?.food_option ||
      payment?.raw_payload?.food_option ||
      payment?.raw_payload?.foodOption ||
      "Regular";

    return NextResponse.json({
      pass: {
        id: pass.id,
        passCode: pass.pass_code,
        qrToken: pass.qr_token,
        attendeeName: pass.attendee_name,
        enrollmentId: pass.enrollment_id,
        department: booking?.department || "Cloud & DevOps",
        mobileNumber: booking?.mobile_number || "",
        foodOption: resolvedFoodOption,
        passTypeName: pass.pass_type_name,
        eventTitle: pass.event_title || eventRow?.title || "AWS Student Builder Group",
        entryStatus: pass.entry_status,
        status: pass.status,
        enteredAt: pass.entered_at,
        eventDate: eventDateStr,
        eventTime: evInfo?.event_time || "9:00 AM Onwards",
        venueName: evInfo?.venue_name || "LJIET Auditorium",
        venueLocation: evInfo?.venue_location || "Ahmedabad",
        recipientEmail: booking?.email || null,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
