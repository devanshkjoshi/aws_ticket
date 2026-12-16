import { NextResponse, after } from "next/server";
import crypto from "crypto";
import { createAdminClient, isSupabaseConfigured } from "../../../../utils/supabase/admin";
import { generateQrToken, generatePassCode } from "@/lib/qr/generate-qr";
import { generatePassPdf } from "@/lib/pdf/generate-pass-pdf";
import { formatEventDate } from "@/lib/event-config";
import { getEmailProvider } from "@/lib/email";
import {
  validateIndianMobileNumber,
  isValidGender,
} from "@/lib/validators";
import { recordScanInGoogleSheet, recordScanInGoogleSheetAsync } from "@/lib/google-sheets/sync-scan";
import { NO_STORE_HEADERS, revalidateAllEventRoutes } from "@/lib/cache-revalidate";
import { requireAdminContext } from "@/lib/admin/session";
import { sanitizePostgrestValue } from "@/lib/security/postgrest";
import { resolveAppBaseUrl } from "@/lib/url";

function scheduleBackground(task: () => Promise<void> | void): void {
  try {
    after(async () => {
      await task();
    });
  } catch {
    Promise.resolve()
      .then(task)
      .catch(() => {});
  }
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function resolveEventInfo(supabase: ReturnType<typeof createAdminClient>, eventId?: string | null) {
  if (eventId) {
    const { data: ev } = await supabase.from("events").select("*").eq("id", eventId).maybeSingle();
    if (ev) return ev;
  }
  const { data: firstEv } = await supabase
    .from("events")
    .select("*")
    .order("is_featured", { ascending: false })
    .order("event_date", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (firstEv) return firstEv;

  const { data: settings } = await supabase.from("event_settings").select("*").limit(1).maybeSingle();
  return settings || null;
}

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || "";
    const status = searchParams.get("status") || "all";
    const eventId = searchParams.get("eventId") || "";

    if (!isSupabaseConfigured()) {
      return NextResponse.json({ attendees: [] }, { headers: NO_STORE_HEADERS });
    }

    const supabase = createAdminClient();
    const reqOrigin = request.headers.get("origin");
    const baseAppUrl = (
      reqOrigin && !reqOrigin.includes("undefined")
        ? reqOrigin
        : process.env.NEXT_PUBLIC_APP_URL || "https://aws-sbg-ljiet.vercel.app"
    ).replace(/\/+$/, "");

    let query = supabase
      .from("bookings")
      .select(
        "id, event_id, pass_type_id, user_id, full_name, enrollment_id, department, year_semester, mobile_number, email, gender, food_option, selected_track, custom_answers_json, base_amount, discount_amount, coupon_code, convenience_fee, tax_amount, tax_breakdown_json, approval_token, approved_at, amount, status, created_at, events(id, title, slug), pass_types(id, name), passes(id, pass_code, qr_token, status, entry_status, entered_at, pass_type_name, event_title, event_id), payments(id, provider, provider_payment_id, status, raw_payload)"
      )
      .order("created_at", { ascending: false });

    if (eventId && eventId !== "ALL") {
      query = query.eq("event_id", eventId);
    }

    // Status filter
    if (status && status !== "all") {
      if (status === "paid") {
        query = query.eq("status", "CONFIRMED");
      } else if (status === "pending_approval") {
        query = query.eq("status", "PENDING_APPROVAL");
      } else if (status === "approved_unpaid") {
        query = query.eq("status", "APPROVED_UNPAID");
      } else if (status === "pending") {
        query = query.eq("status", "PENDING");
      } else if (status === "failed") {
        query = query.in("status", ["CANCELLED", "FAILED"]);
      }
    }

    // Search query by name or enrollment ID
    const safeSearch = sanitizePostgrestValue(search);
    if (safeSearch) {
      query = query.or(
        `full_name.ilike.%${safeSearch}%,enrollment_id.ilike.%${safeSearch}%,email.ilike.%${safeSearch}%`
      );
    }

    const { data: attendees, error } = await query.limit(200);

    if (error) {
      return NextResponse.json({ attendees: [] }, { headers: NO_STORE_HEADERS });
    }

    return NextResponse.json({ attendees: attendees || [] }, { headers: NO_STORE_HEADERS });
  } catch (err: any) {
    return NextResponse.json({ attendees: [] }, { headers: NO_STORE_HEADERS });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured." },
        { status: 500 }
      );
    }

    const body = await request.json();
    const {
      bookingId,
      status,
      fullName,
      enrollmentId,
      email,
      mobileNumber,
      department,
      gender,
      foodOption,
      amount,
      paymentMethod,
      paymentReference,
      passEntryStatus,
      passStatus,
      sendEmail,
      action,
      rejectionReason,
      approvalNote,
    } = body;

    if (!bookingId) {
      return NextResponse.json(
        { error: "Missing booking ID." },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const reqOrigin = request.headers.get("origin");
    const baseAppUrl = (
      reqOrigin && !reqOrigin.includes("undefined")
        ? reqOrigin
        : process.env.NEXT_PUBLIC_APP_URL || "https://aws-sbg-ljiet.vercel.app"
    ).replace(/\/+$/, "");

    // 1. Fetch current booking record
    const { data: currentBooking, error: fetchErr } = await supabase
      .from("bookings")
      .select("*, passes(*), payments(*)")
      .eq("id", bookingId)
      .single();

    if (fetchErr || !currentBooking) {
      return NextResponse.json(
        { error: "Attendee booking not found." },
        { status: 404 }
      );
    }

    // Special Action: Resend Pass Email only
    const existingPass = Array.isArray(currentBooking.passes)
      ? currentBooking.passes[0]
      : currentBooking.passes;

    // Special Action: Approve Registration & Email Payment Link
    if (action === "approve_for_payment") {
      const evInfo = await resolveEventInfo(supabase, currentBooking.event_id);
      const { data: ptRow } = currentBooking.pass_type_id
        ? await supabase.from("pass_types").select("name").eq("id", currentBooking.pass_type_id).maybeSingle()
        : { data: null };
      const passTypeLabel = ptRow?.name || "Approved Pass";
      const eventDateStr = formatEventDate(evInfo?.event_date).passFormat;
      const payableAmount = Math.max(0, Number(currentBooking.amount || 0));

      // If payable amount is 0, auto-confirm & issue pass immediately
      if (payableAmount === 0) {
        await supabase
          .from("bookings")
          .update({
            status: "CONFIRMED",
            approved_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", bookingId);

        let passRec = existingPass;
        if (!passRec) {
          const { data: createdPass } = await supabase
            .from("passes")
            .insert({
              booking_id: bookingId,
              event_id: currentBooking.event_id || evInfo?.id || null,
              event_title: evInfo?.title || "AWS Student Builder Group",
              pass_code: generatePassCode(),
              qr_token: generateQrToken(),
              attendee_name: currentBooking.full_name,
              enrollment_id: currentBooking.enrollment_id,
              pass_type_name: passTypeLabel,
              status: "ACTIVE",
              entry_status: "NOT_ENTERED",
            })
            .select("*")
            .single();
          passRec = createdPass;
        }

        if (passRec) {
          const pdfBuffer = await generatePassPdf({
            passCode: passRec.pass_code,
            registrationCode: currentBooking.registration_code || currentBooking.enrollment_id,
            qrToken: passRec.qr_token,
            attendeeName: currentBooking.full_name,
            enrollmentId: currentBooking.enrollment_id,
            passTypeName: passTypeLabel,
            eventTitle: evInfo?.title || "AWS Student Builder Group",
            eventSubtitle: evInfo?.subtitle || "",
            eventDate: eventDateStr,
            eventTime: evInfo?.event_time || "9:00 AM Onwards",
            venueName: evInfo?.venue_name || "LJIET Auditorium",
            venueLocation: evInfo?.venue_location ?? "",
            department: currentBooking.department,
            foodOption: currentBooking.food_option || "Not Included",
            selectedTrack: currentBooking.selected_track || "",
            baseAmount: Number(currentBooking.base_amount || 0),
            discountAmount: Number(currentBooking.discount_amount || 0),
            couponCode: currentBooking.coupon_code || null,
            convenienceFee: 0,
            taxAmount: 0,
            paidAmount: 0,
            ticketDesign: evInfo?.ticket_design_json || null,
          });
          await getEmailProvider().sendPassEmail({
            toEmail: currentBooking.email,
            attendeeName: currentBooking.full_name,
            enrollmentId: currentBooking.enrollment_id,
            passCode: passRec.pass_code,
            passType: passTypeLabel,
            eventTitle: evInfo?.title || "AWS Student Builder Group",
            eventDate: eventDateStr,
            eventTime: evInfo?.event_time || "9:00 AM Onwards",
            venueName: `${evInfo?.venue_name || "LJIET Auditorium"}, ${evInfo?.venue_location || "Ahmedabad"}`,
            passUrl: `${baseAppUrl}/pass/${passRec.id}`,
            pdfBuffer,
            pdfFileName: `AWS-SBG-LJIET-${passRec.pass_code}.pdf`,
          });
        }

        revalidateAllEventRoutes(evInfo?.slug);
        return NextResponse.json(
          {
            success: true,
            message: `Approved! ₹0 ticket confirmed and pass emailed to ${currentBooking.email}.`,
            booking: { ...currentBooking, status: "CONFIRMED", passes: passRec ? [passRec] : [] },
          },
          { headers: NO_STORE_HEADERS }
        );
      }

      const approvalToken =
        currentBooking.approval_token || crypto.randomUUID().replace(/-/g, "");
      const approvedAt = new Date().toISOString();

      await supabase
        .from("bookings")
        .update({
          status: "APPROVED_UNPAID",
          approval_token: approvalToken,
          approved_at: approvedAt,
          updated_at: approvedAt,
        })
        .eq("id", bookingId);

      const paymentUrl = `${baseAppUrl}/checkout/booking/${bookingId}?token=${approvalToken}`;

      const emailResult = await getEmailProvider().sendApprovalPaymentEmail({
        toEmail: currentBooking.email,
        attendeeName: currentBooking.full_name,
        enrollmentId: currentBooking.enrollment_id,
        eventTitle: evInfo?.title || "AWS Student Builder Group",
        passType: passTypeLabel,
        amount: payableAmount,
        paymentUrl,
        eventDate: eventDateStr,
        eventTime: evInfo?.event_time || "9:00 AM Onwards",
        venueName: `${evInfo?.venue_name || "LJIET Auditorium"}, ${evInfo?.venue_location || "Ahmedabad"}`,
      });

      revalidateAllEventRoutes(evInfo?.slug);

      return NextResponse.json(
        {
          success: true,
          paymentUrl,
          emailSent: emailResult.success,
          message: emailResult.success
            ? `Approved! Payment link emailed to ${currentBooking.email}.`
            : `Approved! Email dispatch skipped (${emailResult.error || "SMTP not set"}) — share the payment link below manually.`,
          booking: {
            ...currentBooking,
            status: "APPROVED_UNPAID",
            approval_token: approvalToken,
            approved_at: approvedAt,
          },
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // Special Action: Reject Approval Application & Email User
    if (action === "reject_approval") {
      const evInfo = await resolveEventInfo(supabase, currentBooking.event_id);
      const { data: ptRow } = currentBooking.pass_type_id
        ? await supabase.from("pass_types").select("name").eq("id", currentBooking.pass_type_id).maybeSingle()
        : { data: null };
      const passTypeLabel = ptRow?.name || "Event Pass";
      const cleanReason =
        typeof rejectionReason === "string" && rejectionReason.trim().length > 0
          ? rejectionReason.trim()
          : typeof approvalNote === "string" && approvalNote.trim().length > 0
          ? approvalNote.trim()
          : undefined;
      const nowIso = new Date().toISOString();

      await supabase
        .from("bookings")
        .update({
          status: "CANCELLED",
          approval_note: cleanReason || currentBooking.approval_note || null,
          updated_at: nowIso,
        })
        .eq("id", bookingId);

      if (existingPass) {
        await supabase
          .from("passes")
          .update({
            status: "CANCELLED",
            updated_at: nowIso,
          })
          .eq("id", existingPass.id);
      }

      const emailResult = await getEmailProvider().sendApprovalRejectedEmail({
        toEmail: currentBooking.email,
        attendeeName: currentBooking.full_name,
        enrollmentId: currentBooking.enrollment_id,
        eventTitle: evInfo?.title || "AWS Student Builder Group",
        passType: passTypeLabel,
        reason: cleanReason,
        eventsUrl: baseAppUrl,
      });

      revalidateAllEventRoutes(evInfo?.slug);

      return NextResponse.json(
        {
          success: true,
          emailSent: emailResult.success,
          message: emailResult.success
            ? `Application rejected and notification emailed to ${currentBooking.email}.`
            : `Application rejected (${emailResult.error || "SMTP email skipped"}).`,
          booking: {
            ...currentBooking,
            status: "CANCELLED",
            approval_note: cleanReason || currentBooking.approval_note || null,
          },
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // Special Action: Resend Pass Email only
    if (action === "resend_email") {
      if (!existingPass) {
        return NextResponse.json(
          { error: "Cannot send email: No active pass exists for this booking." },
          { status: 400 }
        );
      }

      const evInfo = await resolveEventInfo(supabase, existingPass.event_id || currentBooking.event_id);
      const eventDateStr = formatEventDate(evInfo?.event_date).passFormat;
      const firstPayment = Array.isArray(currentBooking.payments)
        ? currentBooking.payments[0]
        : currentBooking.payments;

      const pdfBuffer = await generatePassPdf({
        passCode: existingPass.pass_code,
        registrationCode: currentBooking.registration_code || currentBooking.enrollment_id,
        qrToken: existingPass.qr_token,
        attendeeName: currentBooking.full_name,
        enrollmentId: currentBooking.enrollment_id,
        passTypeName: existingPass.pass_type_name || "Entry Pass",
        eventTitle: evInfo?.title || existingPass.event_title || "AWS Student Builder Group",
        eventSubtitle: evInfo?.subtitle || "",
        eventCategory: evInfo?.category || "AWS Event",
        eventDate: eventDateStr,
        eventTime: evInfo?.event_time || "9:00 AM Onwards",
        venueName: evInfo?.venue_name || "LJIET Auditorium",
        venueLocation: evInfo?.venue_location ?? "",
        department: currentBooking.department || "Cloud & DevOps",
        foodOption: currentBooking.food_option || "Not Included",
        selectedTrack: currentBooking.selected_track || "",
        baseAmount: Number(currentBooking.base_amount ?? currentBooking.amount ?? 0),
        discountAmount: Number(currentBooking.discount_amount ?? 0),
        couponCode: currentBooking.coupon_code || null,
        convenienceFee: Number(currentBooking.convenience_fee ?? 0),
        taxAmount: Number(currentBooking.tax_amount ?? 0),
        taxBreakdown: Array.isArray(currentBooking.tax_breakdown_json) ? currentBooking.tax_breakdown_json : [],
        paidAmount: Number(currentBooking.amount ?? 0),
        txnId: firstPayment?.provider_payment_id || `AWS-${existingPass.pass_code}`,
        ticketDesign: evInfo?.ticket_design_json || null,
      });

      const emailProvider = getEmailProvider();
      await emailProvider.sendPassEmail({
        toEmail: currentBooking.email,
        attendeeName: currentBooking.full_name,
        enrollmentId: currentBooking.enrollment_id,
        passCode: existingPass.pass_code,
        passType: existingPass.pass_type_name || "Entry Pass",
        eventTitle: evInfo?.title || "AWS Student Builder Group",
        eventDate: eventDateStr,
        eventTime: evInfo?.event_time || "9:00 AM Onwards",
        venueName: `${evInfo?.venue_name || "LJIET Auditorium"}, ${evInfo?.venue_location || "Ahmedabad"}`,
        passUrl: `${baseAppUrl}/pass/${existingPass.id}`,
        pdfBuffer,
        pdfFileName: `AWS-SBG-LJIET-${existingPass.pass_code}.pdf`,
      });

      return NextResponse.json({
        success: true,
        message: `Pass email successfully resent to ${currentBooking.email}!`,
      });
    }

    // 2. Prepare booking updates
    const targetStatus = status || currentBooking.status;
    const targetFullName = fullName?.trim() || currentBooking.full_name;
    const targetEnrollment = enrollmentId?.trim()
      ? enrollmentId.trim().toUpperCase()
      : currentBooking.enrollment_id;
    const targetEmail = email?.trim() || currentBooking.email;
    let targetMobile = currentBooking.mobile_number;
    if (mobileNumber && mobileNumber.trim()) {
      const mobileCheck = validateIndianMobileNumber(mobileNumber);
      if (!mobileCheck.isValid) {
        return NextResponse.json(
          { error: mobileCheck.error },
          { status: 400 }
        );
      }
      targetMobile = mobileCheck.cleanNumber;
    }
    const targetDept = department?.trim() || currentBooking.department;
    const targetAmount = typeof amount === "number" ? amount : currentBooking.amount;

    const bookingUpdates: any = {
      status: targetStatus,
      full_name: targetFullName,
      enrollment_id: targetEnrollment,
      email: targetEmail,
      mobile_number: targetMobile,
      department: targetDept,
      amount: targetAmount,
      updated_at: new Date().toISOString(),
    };

    if (gender && isValidGender(gender)) {
      bookingUpdates.gender = gender;
    }
    if (typeof foodOption === "string" && foodOption.trim()) {
      bookingUpdates.food_option = foodOption.trim();
    } else if (foodOption === null) {
      bookingUpdates.food_option = null;
    }

    const { error: updateBookingErr } = await supabase
      .from("bookings")
      .update(bookingUpdates)
      .eq("id", bookingId);

    if (updateBookingErr) {
      if (updateBookingErr.code === "23505") {
        return NextResponse.json(
          { error: "Enrollment number already exists for another booking." },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: `Failed to update booking: ${updateBookingErr.message}` },
        { status: 500 }
      );
    }

    let activePass = Array.isArray(currentBooking.passes)
      ? currentBooking.passes[0]
      : currentBooking.passes || null;

    // 3. Handle Pass Creation or Updating based on Status
    if (targetStatus === "CONFIRMED") {
      const evInfoForPass = await resolveEventInfo(supabase, currentBooking.event_id);
      const { data: ptRow } = currentBooking.pass_type_id
        ? await supabase.from("pass_types").select("name").eq("id", currentBooking.pass_type_id).maybeSingle()
        : { data: null };
      const resolvedPassTypeName = ptRow?.name || activePass?.pass_type_name || "Builder Pass";

      const chosenMethod = (paymentMethod || "Cash").trim();
      const isRazorpayMode = chosenMethod.toLowerCase() === "razorpay";
      const resolvedProvider = isRazorpayMode ? "razorpay" : "manual_admin";

      if (!activePass) {
        // Create new pass for newly confirmed booking
        const passCode = generatePassCode();
        const qrToken = generateQrToken();

        const { data: newPass, error: createPassErr } = await supabase
          .from("passes")
          .insert({
            booking_id: bookingId,
            event_id: currentBooking.event_id || evInfoForPass?.id || null,
            event_title: evInfoForPass?.title || "AWS Student Builder Group",
            pass_code: passCode,
            qr_token: qrToken,
            attendee_name: targetFullName,
            enrollment_id: targetEnrollment,
            pass_type_name: resolvedPassTypeName,
            status: passStatus || "ACTIVE",
            entry_status: passEntryStatus || "NOT_ENTERED",
            entered_at: passEntryStatus === "ENTERED" ? new Date().toISOString() : null,
          })
          .select("*")
          .single();

        if (createPassErr) {
          console.error("Failed to generate pass on status update:", createPassErr);
        } else {
          activePass = newPass;
        }

        // Upsert payment record with accurate paymentMode (Cash / UPI / Razorpay)
        if (currentBooking.payments && currentBooking.payments.length > 0) {
          const targetPay = currentBooking.payments[currentBooking.payments.length - 1];
          await supabase
            .from("payments")
            .update({
              provider: resolvedProvider,
              status: "SUCCESS",
              amount: targetAmount,
              provider_payment_id:
                paymentReference?.trim() ||
                targetPay.provider_payment_id ||
                `ADMIN_${chosenMethod.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_${Date.now()}`,
              raw_payload: {
                ...(targetPay.raw_payload || {}),
                payment_method: chosenMethod,
                reference: paymentReference || null,
                updated_by: "admin",
              },
              updated_at: new Date().toISOString(),
            })
            .eq("id", targetPay.id);
        } else {
          await supabase.from("payments").insert({
            booking_id: bookingId,
            provider: resolvedProvider,
            provider_order_id: `MANUAL_${Date.now()}`,
            provider_payment_id:
              paymentReference?.trim() ||
              `ADMIN_${chosenMethod.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_${Date.now()}`,
            amount: targetAmount,
            currency: "INR",
            status: "SUCCESS",
            raw_payload: {
              payment_method: chosenMethod,
              reference: paymentReference || null,
              created_by: "admin",
            },
          });
        }
      } else {
        // Update existing pass details
        const passUpdates: any = {
          attendee_name: targetFullName,
          enrollment_id: targetEnrollment,
          updated_at: new Date().toISOString(),
        };

        if (passStatus) {
          passUpdates.status = passStatus;
        }

        if (passEntryStatus) {
          passUpdates.entry_status = passEntryStatus;
          if (passEntryStatus === "ENTERED" && activePass.entry_status !== "ENTERED") {
            passUpdates.entered_at = new Date().toISOString();
            await recordScanInGoogleSheet({
              attendeeName: currentBooking.full_name,
              enrollmentId: currentBooking.enrollment_id,
              department: currentBooking.department || "-",
              mobileNumber: currentBooking.mobile_number || "-",
              foodOption: currentBooking.food_option || "Regular",
              passCode: activePass.pass_code,
              passType: activePass.pass_type_name || "Entry Pass",
              scannedBy: "Admin Manual",
            }).catch(() => {});
          } else if (passEntryStatus === "NOT_ENTERED") {
            passUpdates.entered_at = null;
          }
        }

        const { data: updatedPass } = await supabase
          .from("passes")
          .update(passUpdates)
          .eq("id", activePass.id)
          .select("*")
          .single();

        if (updatedPass) {
          activePass = updatedPass;
        }
      }

      // Dispatch email if requested
      if (sendEmail && activePass) {
        try {
          const evInfo = await resolveEventInfo(supabase, activePass.event_id || currentBooking.event_id);
          const eventDateStr = formatEventDate(evInfo?.event_date).passFormat;
          const payRec = Array.isArray(currentBooking.payments) ? currentBooking.payments[currentBooking.payments.length - 1] : currentBooking.payments;

          const pdfBuffer = await generatePassPdf({
            passCode: activePass.pass_code,
            registrationCode: currentBooking.registration_code || targetEnrollment,
            qrToken: activePass.qr_token,
            attendeeName: targetFullName,
            enrollmentId: targetEnrollment,
            passTypeName: activePass.pass_type_name || resolvedPassTypeName,
            eventTitle: evInfo?.title || activePass.event_title || "AWS Student Builder Group",
            eventSubtitle: evInfo?.subtitle || "",
            eventCategory: evInfo?.category || "AWS Event",
            eventDate: eventDateStr,
            eventTime: evInfo?.event_time || "9:00 AM Onwards",
            venueName: evInfo?.venue_name || "LJIET Auditorium",
            venueLocation: evInfo?.venue_location ?? "",
            department: targetDept,
            mobileNumber: targetMobile,
            selectedTrack: currentBooking.selected_track || "",
            foodOption: bookingUpdates.food_option ?? currentBooking.food_option ?? "Not Included",
            baseAmount: Number(currentBooking.base_amount ?? targetAmount ?? 0),
            discountAmount: Number(currentBooking.discount_amount ?? 0),
            couponCode: currentBooking.coupon_code || null,
            convenienceFee: Number(currentBooking.convenience_fee ?? 0),
            taxAmount: Number(currentBooking.tax_amount ?? 0),
            taxBreakdown: Array.isArray(currentBooking.tax_breakdown_json) ? currentBooking.tax_breakdown_json : [],
            paidAmount: Number(targetAmount ?? 0),
            paymentStatus: "Completed",
            txnId: payRec?.provider_payment_id || paymentReference || `AWS-${activePass.pass_code}`,
            ticketDesign: evInfo?.ticket_design_json || null,
          });

          const emailProvider = getEmailProvider();
          await emailProvider.sendPassEmail({
            toEmail: targetEmail,
            attendeeName: targetFullName,
            enrollmentId: targetEnrollment,
            passCode: activePass.pass_code,
            passType: activePass.pass_type_name || "Entry Pass",
            eventTitle: evInfo?.title || "AWS Student Builder Group",
            eventDate: eventDateStr,
            eventTime: evInfo?.event_time || "9:00 AM Onwards",
            venueName: `${evInfo?.venue_name || "LJIET Auditorium"}, ${evInfo?.venue_location || "Ahmedabad"}`,
            passUrl: `${baseAppUrl}/pass/${activePass.id}`,
            pdfBuffer,
            pdfFileName: `AWS-SBG-LJIET-${activePass.pass_code}.pdf`,
          });
        } catch (emailErr) {
          console.error("Error dispatching email during admin update:", emailErr);
        }
      }
    } else if (targetStatus === "CANCELLED" || targetStatus === "FAILED") {
      // If pass exists, update status
      if (activePass) {
        await supabase
          .from("passes")
          .update({
            status: targetStatus === "CANCELLED" ? "CANCELLED" : "REVOKED",
            updated_at: new Date().toISOString(),
          })
          .eq("id", activePass.id);
      }

      if (
        targetStatus === "CANCELLED" &&
        sendEmail !== false &&
        (currentBooking.status === "PENDING_APPROVAL" || currentBooking.status === "APPROVED_UNPAID")
      ) {
        try {
          const evInfo = await resolveEventInfo(supabase, currentBooking.event_id);
          const { data: ptRow } = currentBooking.pass_type_id
            ? await supabase.from("pass_types").select("name").eq("id", currentBooking.pass_type_id).maybeSingle()
            : { data: null };
          await getEmailProvider().sendApprovalRejectedEmail({
            toEmail: targetEmail,
            attendeeName: targetFullName,
            enrollmentId: targetEnrollment,
            eventTitle: evInfo?.title || "AWS Student Builder Group",
            passType: ptRow?.name || "Event Pass",
            reason:
              typeof rejectionReason === "string" && rejectionReason.trim()
                ? rejectionReason.trim()
                : undefined,
            eventsUrl: baseAppUrl,
          });
        } catch (rejEmailErr) {
          console.error("Failed to dispatch cancellation notification email:", rejEmailErr);
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: `Attendee details and status updated to ${targetStatus} successfully!`,
      booking: {
        ...currentBooking,
        ...bookingUpdates,
        passes: activePass ? [activePass] : [],
      },
    });
  } catch (err: any) {
    console.error("Admin attendee PATCH error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to update attendee status." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured." },
        { status: 500 }
      );
    }

    const body = await request.json();
    const {
      eventId,
      passTypeId,
      fullName,
      enrollmentId,
      department,
      yearSemester = "1st Year",
      mobileNumber,
      email,
      gender,
      foodOption,
      selectedTrack = "",
      customAnswers = {},
      amount = 349,
      status = "CONFIRMED",
      paymentMethod = "Cash",
      paymentReference = "",
      sendEmail = true,
    } = body;

    // 1. Validation
    if (!fullName || !enrollmentId || !department || !mobileNumber || !email) {
      return NextResponse.json(
        { error: "Full Name, Enrollment Number, Branch, Mobile Number, and Email are required." },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const reqOrigin = request.headers.get("origin");
    const baseAppUrl = (
      reqOrigin && !reqOrigin.includes("undefined")
        ? reqOrigin
        : process.env.NEXT_PUBLIC_APP_URL || "https://aws-sbg-ljiet.vercel.app"
    ).replace(/\/+$/, "");
    const evInfo = await resolveEventInfo(supabase, eventId);
    const resolvedEventId = eventId || evInfo?.id || null;

    if (evInfo?.collect_gender !== false && (!gender || !isValidGender(gender))) {
      return NextResponse.json(
        { error: "Please select a valid Gender (Male, Female, or Other)." },
        { status: 400 }
      );
    }

    const resolvedFoodOption =
      evInfo?.has_food_option && foodOption && String(foodOption).trim()
        ? String(foodOption).trim()
        : evInfo?.has_food_option
          ? "Regular"
          : null;

    const mobileValidation = validateIndianMobileNumber(mobileNumber);
    if (!mobileValidation.isValid) {
      return NextResponse.json(
        { error: mobileValidation.error },
        { status: 400 }
      );
    }

    const cleanEnrollment = enrollmentId.trim().toUpperCase();
    const cleanEmail = email.trim().toLowerCase();
    const cleanMobile = mobileValidation.cleanNumber;
    const cleanName = fullName.trim();
    const cleanDept = department.trim();
    const cleanYear = yearSemester || "1st Year";
    const targetStatus = status === "PENDING" ? "PENDING" : "CONFIRMED";
    const targetAmount = Math.max(0, Number(amount) || 0);

    // 2. Check for duplicate enrollment number scoped to the event
    let dupQuery = supabase
      .from("bookings")
      .select("id, full_name, enrollment_id")
      .eq("enrollment_id", cleanEnrollment);
    if (resolvedEventId) {
      dupQuery = dupQuery.eq("event_id", resolvedEventId);
    }
    const { data: existingBooking } = await dupQuery.maybeSingle();

    if (existingBooking) {
      return NextResponse.json(
        { error: `An attendee with enrollment number ${cleanEnrollment} is already registered for this event (${existingBooking.full_name}).` },
        { status: 409 }
      );
    }

    // 3. Fetch active pass type
    let activePassType: any = null;
    if (passTypeId) {
      const { data: pt } = await supabase.from("pass_types").select("*").eq("id", passTypeId).maybeSingle();
      activePassType = pt;
    } else if (resolvedEventId) {
      const { data: pt } = await supabase.from("pass_types").select("*").eq("event_id", resolvedEventId).eq("is_active", true).limit(1).maybeSingle();
      activePassType = pt;
    } else {
      const { data: pt } = await supabase.from("pass_types").select("*").eq("is_active", true).limit(1).maybeSingle();
      activePassType = pt;
    }

    // 4. Create booking
    const baseBookingData: any = {
      event_id: resolvedEventId,
      full_name: cleanName,
      enrollment_id: cleanEnrollment,
      department: cleanDept,
      year_semester: cleanYear,
      mobile_number: cleanMobile,
      email: cleanEmail,
      pass_type_id: activePassType?.id || null,
      amount: targetAmount,
      currency: "INR",
      status: targetStatus,
      selected_track: selectedTrack || "",
      custom_answers_json: customAnswers || {},
    };

    let newBooking: any = null;
    let bookingErr: any = null;

    const { data: fullBooking, error: fullErr } = await supabase
      .from("bookings")
      .insert({
        ...baseBookingData,
        gender: gender || null,
        food_option: resolvedFoodOption,
      })
      .select("*")
      .single();

    if (fullBooking) {
      newBooking = fullBooking;
    } else if (fullErr) {
      // Graceful fallback if gender / food_option columns don't exist yet on remote db schema
      const { data: fallbackBooking, error: fallbackErr } = await supabase
        .from("bookings")
        .insert(baseBookingData)
        .select("*")
        .single();

      if (fallbackBooking) {
        newBooking = fallbackBooking;
      } else {
        bookingErr = fallbackErr || fullErr;
      }
    }

    if (bookingErr || !newBooking) {
      return NextResponse.json(
        { error: `Failed to create booking: ${bookingErr?.message || "Unknown error"}` },
        { status: 500 }
      );
    }

    let activePass: any = null;

    // 5. If confirmed, generate pass and payment record
    if (targetStatus === "CONFIRMED") {
      const passCode = generatePassCode();
      const qrToken = generateQrToken();

      const { data: newPass, error: passErr } = await supabase
        .from("passes")
        .insert({
          booking_id: newBooking.id,
          event_id: resolvedEventId,
          event_title: evInfo?.title || "AWS Student Builder Group",
          pass_code: passCode,
          qr_token: qrToken,
          attendee_name: cleanName,
          enrollment_id: cleanEnrollment,
          pass_type_name: activePassType?.name || "Entry Pass",
          status: "ACTIVE",
          entry_status: "NOT_ENTERED",
        })
        .select("*")
        .single();

      if (passErr) {
        console.error("Failed to generate pass for manual attendee:", passErr);
      } else {
        activePass = newPass;
      }

      // Record payment
      await supabase.from("payments").insert({
        booking_id: newBooking.id,
        provider: "manual_admin",
        provider_order_id: `MANUAL_${Date.now()}`,
        provider_payment_id: paymentReference?.trim() || `ADMIN_${(paymentMethod || "CASH").toUpperCase().replace(/[^A-Z0-9]/g, "_")}_${Date.now()}`,
        amount: targetAmount,
        currency: "INR",
        status: "SUCCESS",
        raw_payload: {
          payment_method: paymentMethod,
          reference: paymentReference,
          gender: gender || null,
          food_option: resolvedFoodOption,
          foodOption: resolvedFoodOption,
          created_by: "admin",
          timestamp: new Date().toISOString(),
        },
      });

      // Increment sold count
      if (activePassType?.id) {
        await supabase
          .from("pass_types")
          .update({
            sold_count: (activePassType.sold_count || 0) + 1,
            updated_at: new Date().toISOString(),
          })
          .eq("id", activePassType.id);
      }

      // 6. Asynchronous email dispatch via after()
      if (sendEmail && activePass) {
        const baseAppUrlPost = resolveAppBaseUrl(request);
        scheduleBackground(async () => {
          try {
            const eventDateStr = formatEventDate(evInfo?.event_date).passFormat;

            const pdfBuffer = await generatePassPdf({
              passCode: activePass.pass_code,
              registrationCode: newBooking?.registration_code || cleanEnrollment,
              qrToken: activePass.qr_token,
              attendeeName: cleanName,
              enrollmentId: cleanEnrollment,
              passTypeName: activePass.pass_type_name || "Builder Pass",
              eventTitle: evInfo?.title || "AWS Student Builder Group",
              eventSubtitle: evInfo?.subtitle || "",
              eventCategory: evInfo?.category || "AWS Event",
              eventDate: eventDateStr,
              eventTime: evInfo?.event_time || "9:00 AM Onwards",
              venueName: evInfo?.venue_name || "LJIET Auditorium",
              venueLocation: evInfo?.venue_location ?? "",
              department: cleanDept,
              mobileNumber: cleanMobile,
              selectedTrack: selectedTrack || "",
              foodOption: resolvedFoodOption || "Not Included",
              baseAmount: Number(targetAmount || 0),
              discountAmount: 0,
              convenienceFee: 0,
              taxAmount: 0,
              paidAmount: Number(targetAmount || 0),
              paymentStatus: "Completed",
              txnId: paymentReference?.trim() || `ADMIN-${activePass.pass_code}`,
              ticketDesign: evInfo?.ticket_design_json || null,
            });

            const emailProvider = getEmailProvider();
            await emailProvider.sendPassEmail({
              toEmail: cleanEmail,
              attendeeName: cleanName,
              enrollmentId: cleanEnrollment,
              passCode: activePass.pass_code,
              passType: activePass.pass_type_name || "Entry Pass",
              eventTitle: evInfo?.title || "AWS Student Builder Group",
              eventDate: eventDateStr,
              eventTime: evInfo?.event_time || "9:00 AM Onwards",
              venueName: `${evInfo?.venue_name || "LJIET Auditorium"}, ${evInfo?.venue_location || "Ahmedabad"}`,
              passUrl: `${baseAppUrlPost}/pass/${activePass.id}`,
              pdfBuffer,
              pdfFileName: `AWS-SBG-LJIET-${activePass.pass_code}.pdf`,
            });
          } catch (emailErr) {
            console.error("Failed to send manual attendee pass email:", emailErr);
          }
        });
      }
    }

    revalidateAllEventRoutes(evInfo?.slug);

    return NextResponse.json({
      success: true,
      message: `Attendee ${cleanName} added successfully${activePass ? ` with Pass Code ${activePass.pass_code}` : ""}!`,
      booking: {
        ...newBooking,
        gender: newBooking.gender || gender,
        food_option: newBooking.food_option || resolvedFoodOption,
        foodOption: newBooking.food_option || resolvedFoodOption,
        passes: activePass ? [activePass] : [],
      },
    }, { headers: NO_STORE_HEADERS });
  } catch (err: any) {
    console.error("Admin create attendee POST error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to add attendee." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured." },
        { status: 500 }
      );
    }

    const { searchParams } = new URL(request.url);
    const queryBookingId = searchParams.get("id") || searchParams.get("bookingId");
    const queryAction = searchParams.get("action");

    let body: any = {};
    try {
      body = await request.json();
    } catch {
      // Body can be empty when using query parameters
    }

    const bookingId = body.bookingId || body.id || queryBookingId;
    const bookingIds: string[] = body.bookingIds || (bookingId ? [bookingId] : []);
    const action = body.action || queryAction;

    const supabase = createAdminClient();
    const reqOrigin = request.headers.get("origin");
    const baseAppUrl = (
      reqOrigin && !reqOrigin.includes("undefined")
        ? reqOrigin
        : process.env.NEXT_PUBLIC_APP_URL || "https://aws-sbg-ljiet.vercel.app"
    ).replace(/\/+$/, "");

    // 1. Bulk delete all pending registrations
    if (action === "delete_pending" || action === "delete_all_pending") {
      const { data: pendingBookings, error: fetchErr } = await supabase
        .from("bookings")
        .select("id")
        .eq("status", "PENDING");

      if (fetchErr) {
        return NextResponse.json(
          { error: `Failed to fetch pending bookings: ${fetchErr.message}` },
          { status: 500 }
        );
      }

      const targetIds = (pendingBookings || []).map((b) => b.id);
      if (targetIds.length === 0) {
        return NextResponse.json({
          success: true,
          message: "No pending registrations found to delete.",
          deletedCount: 0,
        });
      }

      // Delete entry_logs & passes
      const { data: passes } = await supabase
        .from("passes")
        .select("id")
        .in("booking_id", targetIds);

      const passIds = (passes || []).map((p) => p.id);
      if (passIds.length > 0) {
        await supabase.from("entry_logs").delete().in("pass_id", passIds);
        await supabase.from("passes").delete().in("id", passIds);
      }

      // Delete payments
      await supabase.from("payments").delete().in("booking_id", targetIds);

      // Delete email logs
      await supabase.from("email_logs").delete().in("booking_id", targetIds);

      // Delete bookings
      const { error: delErr } = await supabase
        .from("bookings")
        .delete()
        .in("id", targetIds);

      if (delErr) {
        return NextResponse.json(
          { error: `Failed to delete pending bookings: ${delErr.message}` },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: `Successfully deleted ${targetIds.length} pending registration${targetIds.length === 1 ? "" : "s"}!`,
        deletedCount: targetIds.length,
      });
    }

    // 2. Individual / selected deletion
    if (bookingIds.length === 0) {
      return NextResponse.json(
        { error: "Missing booking ID(s) to delete." },
        { status: 400 }
      );
    }

    // Fetch existing bookings to handle pass type sold_count adjustment if needed
    const { data: targetBookings, error: fetchErr } = await supabase
      .from("bookings")
      .select("id, full_name, status, pass_type_id")
      .in("id", bookingIds);

    if (fetchErr || !targetBookings || targetBookings.length === 0) {
      return NextResponse.json(
        { error: "Registration(s) not found." },
        { status: 404 }
      );
    }

    const validIds = targetBookings.map((b) => b.id);

    // Delete entry_logs & passes
    const { data: passes } = await supabase
      .from("passes")
      .select("id")
      .in("booking_id", validIds);

    const passIds = (passes || []).map((p) => p.id);
    if (passIds.length > 0) {
      await supabase.from("entry_logs").delete().in("pass_id", passIds);
      await supabase.from("passes").delete().in("id", passIds);
    }

    // Delete payments
    await supabase.from("payments").delete().in("booking_id", validIds);

    // Delete email logs
    await supabase.from("email_logs").delete().in("booking_id", validIds);

    // Delete bookings
    const { error: delErr } = await supabase
      .from("bookings")
      .delete()
      .in("id", validIds);

    if (delErr) {
      return NextResponse.json(
        { error: `Failed to delete registration: ${delErr.message}` },
        { status: 500 }
      );
    }

    // Decrement sold_count on pass_types if confirmed passes were deleted
    for (const b of targetBookings) {
      if (b.status === "CONFIRMED" && b.pass_type_id) {
        const { data: pt } = await supabase
          .from("pass_types")
          .select("id, sold_count")
          .eq("id", b.pass_type_id)
          .maybeSingle();

        if (pt && (pt.sold_count || 0) > 0) {
          await supabase
            .from("pass_types")
            .update({
              sold_count: Math.max(0, (pt.sold_count || 1) - 1),
              updated_at: new Date().toISOString(),
            })
            .eq("id", pt.id);
        }
      }
    }

    const attendeeLabel =
      targetBookings.length === 1
        ? targetBookings[0].full_name
        : `${targetBookings.length} registrations`;

    return NextResponse.json({
      success: true,
      message: `Registration for ${attendeeLabel} deleted successfully.`,
      deletedCount: validIds.length,
    });
  } catch (err: any) {
    console.error("Admin delete attendee error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to delete registration." },
      { status: 500 }
    );
  }
}

