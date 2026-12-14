import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { generatePassPdf } from "@/lib/pdf/generate-pass-pdf";
import { formatEventDate } from "@/lib/event-config";
import { ADMIN_COOKIE_NAME, getAdminSession } from "@/lib/admin/auth";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ passId: string }> }
) {
  try {
    const { passId } = await params;
    const { searchParams } = new URL(request.url);
    const providedToken = searchParams.get("token")?.trim() || "";

    if (!passId) {
      return NextResponse.json({ error: "Pass ID required" }, { status: 400 });
    }

    if (!isSupabaseConfigured()) {
      const displayCode = passId.startsWith("TCP26-") || passId.startsWith("CP") || passId.startsWith("AWS") ? passId : "AWS26-7K9M2X";
      const pdfBuffer = await generatePassPdf({
        passCode: displayCode,
        qrToken: displayCode,
        attendeeName: "Riya Patel",
        enrollmentId: "AWS-2026-01",
        passTypeName: "AWS All-Access Pass",
        eventDate: "20 Dec 2026",
        eventTime: "9:00 AM Onwards",
        venueName: "LJIET Auditorium",
        venueLocation: "Ahmedabad",
        department: "Cloud & DevOps",
        mobileNumber: "98765 43210",
        foodOption: "Regular",
      });

      const response = new NextResponse(pdfBuffer as any);
      response.headers.set("Content-Type", "application/pdf");
      response.headers.set(
        "Content-Disposition",
        `attachment; filename="AWS-SBG-LJIET-${displayCode}.pdf"`
      );
      response.headers.set("Cache-Control", "no-store, max-age=0");
      return response;
    }

    const supabase = createAdminClient();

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

    if (pass) {
      const cookieStore = await cookies();
      const adminSession = await getAdminSession(cookieStore.get(ADMIN_COOKIE_NAME)?.value);
      const isAdmin = Boolean(adminSession && adminSession.role !== "scanner");
      const tokenMatches = Boolean(providedToken && pass.qr_token === providedToken);

      // Protect against unauthorized enumeration using guessable pass_code:
      // allow if authenticated admin, valid opaque qr_token query param, or unguessable pass UUID / qr_token
      if (!isAdmin && !tokenMatches && !isUuid && !isQrToken) {
        return NextResponse.json(
          { error: "Unauthorized ticket download. Valid validation token or admin session required." },
          { status: 403 }
        );
      }
    }

    if (error || !pass) {
      if (passId === "demo-pass-123" || error?.code === "PGRST205" || passId.startsWith("demo")) {
        const displayCode = passId.startsWith("TCP26-") || passId.startsWith("CP") || passId.startsWith("AWS") ? passId : "AWS26-7K9M2X";
        const pdfBuffer = await generatePassPdf({
          passCode: displayCode,
          qrToken: displayCode,
          attendeeName: "Riya Patel",
          enrollmentId: "AWS-2026-01",
          passTypeName: "AWS All-Access Pass",
          eventDate: "20 Dec 2026",
          eventTime: "9:00 AM Onwards",
          venueName: "LJIET Auditorium",
          venueLocation: "Ahmedabad",
          department: "Cloud & DevOps",
          mobileNumber: "98765 43210",
          foodOption: "Regular",
        });

        const response = new NextResponse(pdfBuffer as any);
        response.headers.set("Content-Type", "application/pdf");
        response.headers.set(
          "Content-Disposition",
          `attachment; filename="AWS-SBG-LJIET-${displayCode}.pdf"`
        );
        response.headers.set("Cache-Control", "no-store, max-age=0");
        return response;
      }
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

    const paymentDate = payment?.created_at
      ? new Date(payment.created_at).toISOString().split("T")[0]
      : booking?.created_at
        ? new Date(booking.created_at).toISOString().split("T")[0]
        : undefined;

    const txnId =
      payment?.provider_payment_id ||
      payment?.provider_order_id ||
      `AWS-${pass.pass_code}`;

    const pdfBuffer = await generatePassPdf({
      passCode: pass.pass_code,
      qrToken: pass.qr_token,
      attendeeName: pass.attendee_name,
      enrollmentId: pass.enrollment_id,
      passTypeName: pass.pass_type_name,
      eventTitle: pass.event_title || eventRow?.title || "AWS Student Builder Group",
      eventCategory: eventRow?.category || "AWS Event",
      eventDate: eventDateStr,
      eventTime: evInfo?.event_time || "9:00 AM Onwards",
      venueName: evInfo?.venue_name || "LJIET Auditorium",
      venueLocation: evInfo?.venue_location || "Ahmedabad",
      department: booking?.department || "Cloud & DevOps",
      mobileNumber: booking?.mobile_number || "",
      foodOption: resolvedFoodOption,
      selectedTrack: booking?.selected_track || "",
      baseAmount: Number(booking?.base_amount ?? booking?.amount ?? 0),
      discountAmount: Number(booking?.discount_amount ?? 0),
      couponCode: booking?.coupon_code || null,
      convenienceFee: Number(booking?.convenience_fee ?? 0),
      taxAmount: Number(booking?.tax_amount ?? 0),
      taxBreakdown: Array.isArray(booking?.tax_breakdown_json) ? booking.tax_breakdown_json : [],
      paidAmount: Number(booking?.amount ?? 0),
      paymentStatus: booking?.status === "CONFIRMED" ? "Completed" : booking?.status || "Completed",
      paymentDate,
      txnId,
    });

    const response = new NextResponse(pdfBuffer as any);
    response.headers.set("Content-Type", "application/pdf");
    response.headers.set(
      "Content-Disposition",
      `attachment; filename="AWS-SBG-LJIET-${pass.pass_code}.pdf"`
    );
    response.headers.set("Cache-Control", "no-store, max-age=0");

    return response;
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
