import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { createClient as createServerAuthClient } from "@/utils/supabase/server";
import { getPaymentProvider } from "@/lib/payments";
import { getEmailProvider } from "@/lib/email";
import { generateQrToken, generatePassCode } from "@/lib/qr/generate-qr";
import { generatePassPdf } from "@/lib/pdf/generate-pass-pdf";
import {
  DEFAULT_AWS_EVENTS,
  computePassTier,
  formatEventDate,
  parseBookingFormConfig,
} from "@/lib/event-config";
import {
  validateIndianMobileNumber,
  isValidGender,
} from "@/lib/validators";
import { revalidateAllEventRoutes } from "@/lib/cache-revalidate";
import { calculateOrderPricing } from "@/lib/pricing";
import crypto from "crypto";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      fullName,
      enrollmentId,
      department,
      yearSemester,
      mobileNumber,
      email,
      passTypeId,
      eventId,
      eventSlug,
      gender,
      foodOption,
      selectedTrack = "",
      customAnswers = {},
      couponCode = "",
    } = body;

    // 1. Base identity checks (Full Name & Email are always required)
    if (!fullName || !email) {
      return NextResponse.json(
        { error: "Please fill in your Full Name and Email Address." },
        { status: 400 }
      );
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const cleanName = String(fullName).trim();
    const cleanYear = yearSemester || "1st Year";

    if (!cleanEmail.includes("@") || !cleanEmail.includes(".")) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const validateDynamicForm = (formCfg: ReturnType<typeof parseBookingFormConfig>) => {
      const sf = formCfg.standardFields;
      const hasEnrollment = Boolean(enrollmentId && String(enrollmentId).trim());
      const hasDept = Boolean(department && String(department).trim());
      const hasMobile = Boolean(mobileNumber && String(mobileNumber).trim());

      if (sf.department.enabled && sf.department.required && !hasDept) {
        return `${sf.department.label || "Department"} is required.`;
      }
      if (sf.enrollmentId.enabled && sf.enrollmentId.required && !hasEnrollment) {
        return `${sf.enrollmentId.label || "Enrollment ID"} is required.`;
      }
      if (hasEnrollment) {
        const trimmed = String(enrollmentId).trim();
        if (trimmed.length < 2 || trimmed.length > 32) {
          return `Invalid ${sf.enrollmentId.label || "Enrollment ID"} format.`;
        }
      }
      if (sf.mobileNumber.enabled && sf.mobileNumber.required && !hasMobile) {
        return `${sf.mobileNumber.label || "Mobile Number"} is required.`;
      }
      if (sf.mobileNumber.enabled && hasMobile) {
        const mobileValidation = validateIndianMobileNumber(mobileNumber);
        if (!mobileValidation.isValid) {
          return mobileValidation.error || "Please enter a valid 10-digit mobile number.";
        }
      }
      return null;
    };

    const rawEnrollment = enrollmentId ? String(enrollmentId).trim().toUpperCase() : "";
    const autoGenEnrollment = `EXT-${Date.now().toString(36).toUpperCase()}`;
    const cleanEnrollment = rawEnrollment || autoGenEnrollment;
    const cleanDept = department && String(department).trim() ? String(department).trim() : "General";
    const mobileValidation = mobileNumber ? validateIndianMobileNumber(mobileNumber) : { isValid: false, cleanNumber: "" };
    const cleanMobile = mobileValidation.isValid ? mobileValidation.cleanNumber : String(mobileNumber || "").trim();

    // Check optional logged-in attendee session
    let authUserId: string | null = null;
    try {
      const authClient = await createServerAuthClient();
      const { data: { user } } = await authClient.auth.getUser();
      if (user?.id) authUserId = user.id;
    } catch {
      // Guest checkout proceeds cleanly
    }

    // Demo fallback mode when Supabase API keys aren't configured
    if (!isSupabaseConfigured()) {
      const demoEvent =
        DEFAULT_AWS_EVENTS.find(
          (e) => e.id === eventId || e.slug === eventSlug
        ) || DEFAULT_AWS_EVENTS[0];

      const cleanGender = demoEvent.collectGender ? (isValidGender(gender) ? gender : "Male") : null;
      const cleanFoodOption = demoEvent.hasFoodOption
        ? (foodOption && String(foodOption).trim()) || demoEvent.foodOptions[0] || "Regular"
        : null;

      const demoTier =
        demoEvent.passTypes.find((pt) => pt.id === passTypeId) ||
        demoEvent.passTypes[0];

      const verifiedPrice = demoTier ? demoTier.effectivePrice : 249;
      const passTypeName = demoTier ? demoTier.name : "Builder Pass";

      // Free RSVP demo flow
      if (verifiedPrice === 0) {
        const passCode = generatePassCode();
        return NextResponse.json({
          success: true,
          isFree: true,
          passId: `demo-pass-${demoEvent.slug}`,
          passCode,
          eventId: demoEvent.id,
          eventTitle: demoEvent.title,
          passTypeName,
          message: "Free RSVP pass confirmed.",
        });
      }

      let orderId = `order_${cleanEnrollment.replace(/[^A-Z0-9]/g, "")}_${Date.now().toString().slice(-6)}`;
      let keyId = process.env.RAZORPAY_KEY_ID || "rzp_test_placeholder";

      if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
        try {
          const paymentProvider = getPaymentProvider();
          const receiptId = `rcpt_${cleanEnrollment.replace(/[^A-Z0-9]/g, "")}_${Date.now().toString().slice(-6)}`;
          const orderResult = await paymentProvider.createOrder({
            amount: verifiedPrice,
            currency: "INR",
            receipt: receiptId,
            notes: {
              eventId: demoEvent.id,
              eventTitle: demoEvent.title,
              enrollmentId: cleanEnrollment,
              studentName: cleanName,
              branch: cleanDept,
              gender: cleanGender || "",
              foodOption: cleanFoodOption || "",
              passTypeName,
            },
          });
          orderId = orderResult.orderId;
          keyId = orderResult.keyId || process.env.RAZORPAY_KEY_ID;
        } catch (err: any) {
          console.error("Razorpay order creation error:", err);
        }
      }

      return NextResponse.json({
        success: true,
        isFree: false,
        bookingId: `demo_booking_${Date.now()}`,
        orderId,
        amount: verifiedPrice,
        currency: "INR",
        keyId,
        eventId: demoEvent.id,
        eventTitle: demoEvent.title,
        passTypeName,
        attendee: {
          fullName: cleanName,
          enrollmentId: cleanEnrollment,
          email: cleanEmail,
          mobileNumber: cleanMobile,
          department: cleanDept,
          gender: cleanGender || "",
          foodOption: cleanFoodOption || "",
        },
      });
    }

    const supabase = createAdminClient();

    // 2. Resolve Target Event from `events` table
    let targetEvent: any = null;
    if (eventId || eventSlug) {
      const isUuid =
        eventId &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          eventId
        );
      let evQuery = supabase.from("events").select("*");
      if (isUuid) {
        evQuery = evQuery.eq("id", eventId);
      } else if (eventSlug) {
        evQuery = evQuery.eq("slug", eventSlug);
      } else {
        evQuery = evQuery.eq("slug", eventId);
      }
      const { data } = await evQuery.maybeSingle();
      targetEvent = data;
    }

    if (!targetEvent) {
      const { data } = await supabase
        .from("events")
        .select("*")
        .eq("status", "PUBLISHED")
        .order("is_featured", { ascending: false })
        .order("event_date", { ascending: true })
        .limit(1)
        .maybeSingle();
      targetEvent = data;
    }

    if (targetEvent) {
      const now = new Date();
      if (!targetEvent.is_sales_active || targetEvent.status !== "PUBLISHED") {
        return NextResponse.json(
          { error: "Registrations for this event are currently closed." },
          { status: 403 }
        );
      }
      if (targetEvent.sales_start_at && now < new Date(targetEvent.sales_start_at)) {
        return NextResponse.json(
          { error: `Registrations open on ${new Date(targetEvent.sales_start_at).toLocaleDateString()}.` },
          { status: 403 }
        );
      }
      if (targetEvent.sales_end_at && now > new Date(targetEvent.sales_end_at)) {
        return NextResponse.json(
          { error: "Registrations for this event have ended." },
          { status: 403 }
        );
      }
    }

    // 2B. Event-specific Booking Form, Gender, Food Option & Custom Fields validation
    const formCfg = parseBookingFormConfig(targetEvent?.custom_fields_json, targetEvent?.collect_gender);
    const stdErr = validateDynamicForm(formCfg);
    if (stdErr) {
      return NextResponse.json({ error: stdErr }, { status: 400 });
    }

    const requiresGender = formCfg.standardFields.gender.enabled && formCfg.standardFields.gender.required;
    if (requiresGender && (!gender || !isValidGender(gender))) {
      return NextResponse.json(
        { error: `Please select a valid ${formCfg.standardFields.gender.label || "Gender"} option.` },
        { status: 400 }
      );
    }
    const cleanGender = formCfg.standardFields.gender.enabled
      ? isValidGender(gender)
        ? gender
        : requiresGender
        ? "Male"
        : null
      : null;

    const hasFoodOption = Boolean(targetEvent?.has_food_option);
    const allowedFoods: string[] =
      Array.isArray(targetEvent?.food_options_json) && targetEvent.food_options_json.length > 0
        ? targetEvent.food_options_json.map(String)
        : ["Regular", "Jain"];
    if (hasFoodOption && (!foodOption || !allowedFoods.includes(String(foodOption)))) {
      return NextResponse.json(
        { error: `Please select a valid Food Option (${allowedFoods.join(" or ")}).` },
        { status: 400 }
      );
    }
    const cleanFoodOption = hasFoodOption ? String(foodOption) : null;

    for (const cf of formCfg.customFields) {
      if (cf.required) {
        const val = customAnswers?.[cf.id];
        if (val === undefined || val === null || String(val).trim() === "" || val === false) {
          return NextResponse.json(
            { error: `Please fill in required field: ${cf.label}` },
            { status: 400 }
          );
        }
      }
    }

    // 3. Resolve Pass Type & Compute Verified Price (regular vs early bird)
    let passType: any = null;
    if (passTypeId) {
      const { data } = await supabase
        .from("pass_types")
        .select("*")
        .eq("id", passTypeId)
        .maybeSingle();
      passType = data;
    } else if (targetEvent) {
      const { data } = await supabase
        .from("pass_types")
        .select("*")
        .eq("event_id", targetEvent.id)
        .eq("is_active", true)
        .order("price", { ascending: true })
        .limit(1)
        .maybeSingle();
      passType = data;
    }

    let verifiedPrice = 399;
    let passTypeName = "Builder Pass";
    let isEarlyBirdBooking = false;

    if (passType) {
      const computed = computePassTier(passType, targetEvent?.offers_json);
      if (computed.salesStatus === "UPCOMING" && computed.salesStartAt) {
        return NextResponse.json(
          { error: `Sales for ${computed.name} open on ${new Date(computed.salesStartAt).toLocaleString()}.` },
          { status: 403 }
        );
      }
      if (computed.salesStatus === "ENDED") {
        return NextResponse.json(
          { error: `Ticket sales for ${computed.name} have ended.` },
          { status: 403 }
        );
      }
      if (passType.sold_count >= passType.capacity || computed.salesStatus === "SOLD_OUT") {
        return NextResponse.json(
          { error: "This pass tier is completely sold out." },
          { status: 400 }
        );
      }
      verifiedPrice = computed.effectivePrice;
      passTypeName = computed.name;
      isEarlyBirdBooking = Boolean(computed.earlyBird?.isActive);
    }

    // Track-specific fee override (when selected track defines a distinct fee)
    if (selectedTrack && Array.isArray(targetEvent?.tracks_json)) {
      const matchedTrack = targetEvent.tracks_json.find(
        (tr: any) =>
          tr?.name &&
          String(tr.name).trim().toLowerCase() === String(selectedTrack).trim().toLowerCase()
      );
      if (
        matchedTrack &&
        matchedTrack.price !== undefined &&
        matchedTrack.price !== null &&
        matchedTrack.price !== "" &&
        !Number.isNaN(Number(matchedTrack.price))
      ) {
        verifiedPrice = Math.max(0, Number(matchedTrack.price));
      }
    }

    // 3B. Validate optional Discount Coupon & compute Taxes / Fees server-side
    let couponRecord: any = null;
    if (couponCode && String(couponCode).trim()) {
      const cleanCode = String(couponCode).trim().toUpperCase();
      const { data: coupons } = await supabase
        .from("discount_coupons")
        .select("*")
        .ilike("code", cleanCode)
        .eq("is_active", true);

      const candidate =
        (coupons || []).find((c: any) => targetEvent?.id && c.event_id === targetEvent.id) ||
        (coupons || []).find((c: any) => !c.event_id);

      if (!candidate) {
        return NextResponse.json({ error: "Invalid or expired coupon code." }, { status: 400 });
      }
      if (candidate.expires_at && new Date(candidate.expires_at) < new Date()) {
        return NextResponse.json({ error: "This coupon code has expired." }, { status: 400 });
      }
      if (Number(candidate.max_uses) > 0 && Number(candidate.used_count) >= Number(candidate.max_uses)) {
        return NextResponse.json({ error: "Coupon usage limit has been reached." }, { status: 400 });
      }
      if (verifiedPrice < Number(candidate.min_amount || 0)) {
        return NextResponse.json(
          { error: `Minimum ticket price of ₹${candidate.min_amount} required for this coupon.` },
          { status: 400 }
        );
      }
      couponRecord = candidate;
    }

    const pricing = calculateOrderPricing({
      basePrice: verifiedPrice,
      convenienceFee: targetEvent?.convenience_fee || 0,
      taxRatePercent: targetEvent?.tax_rate_percent || 0,
      taxLabel: targetEvent?.tax_label || "GST",
      taxApplyOn: targetEvent?.tax_apply_on || "TICKET_AND_FEE",
      coupon: couponRecord
        ? {
            code: couponRecord.code,
            discountType: couponRecord.discount_type,
            discountValue: Number(couponRecord.discount_value),
            minAmount: Number(couponRecord.min_amount || 0),
          }
        : null,
    });

    const requiresApproval = Boolean(passType?.requires_approval);

    // 4. Duplicate Check Scoped Per Event (by enrollment_id when provided, otherwise by email)
    let dupQuery = supabase
      .from("bookings")
      .select("id, status")
      .in("status", ["CONFIRMED", "PENDING_APPROVAL", "APPROVED_UNPAID"]);

    if (rawEnrollment) {
      dupQuery = dupQuery.eq("enrollment_id", cleanEnrollment);
    } else {
      dupQuery = dupQuery.eq("email", cleanEmail);
    }

    if (targetEvent?.id) {
      dupQuery = dupQuery.eq("event_id", targetEvent.id);
    }

    const { data: existingBooking } = await dupQuery.maybeSingle();

    if (existingBooking) {
      const msg =
        existingBooking.status === "CONFIRMED"
          ? `A confirmed pass already exists for ${cleanEnrollment} on this event.`
          : existingBooking.status === "PENDING_APPROVAL"
            ? `A registration request for ${cleanEnrollment} is already awaiting organizer approval.`
            : `A registration for ${cleanEnrollment} has been approved and is awaiting payment.`;
      return NextResponse.json({ error: msg }, { status: 409 });
    }

    // 5. Create or reuse PENDING booking scoped to event_id
    let bookingId = `booking_${Date.now()}`;
    let pendingQuery = supabase
      .from("bookings")
      .select("id")
      .eq("enrollment_id", cleanEnrollment)
      .eq("status", "PENDING");
    if (targetEvent?.id) {
      pendingQuery = pendingQuery.eq("event_id", targetEvent.id);
    }
    const { data: pendingBooking } = await pendingQuery.maybeSingle();

    const approvalToken = requiresApproval ? crypto.randomUUID().replace(/-/g, "") : null;
    const initialStatus = requiresApproval
      ? "PENDING_APPROVAL"
      : pricing.totalAmount === 0
        ? "CONFIRMED"
        : "PENDING";

    const baseBookingData = {
      event_id: targetEvent?.id || null,
      user_id: authUserId,
      full_name: cleanName,
      department: cleanDept,
      year_semester: cleanYear,
      mobile_number: cleanMobile,
      email: cleanEmail,
      pass_type_id: passType?.id || null,
      base_amount: pricing.baseAmount,
      discount_amount: pricing.discountAmount,
      coupon_code: pricing.couponCode,
      convenience_fee: pricing.convenienceFee,
      tax_amount: pricing.taxAmount,
      tax_breakdown_json: pricing.taxBreakdown,
      amount: pricing.totalAmount,
      gender: cleanGender,
      food_option: cleanFoodOption,
      selected_track: typeof selectedTrack === "string" ? selectedTrack.trim() : "",
      custom_answers_json: customAnswers && typeof customAnswers === "object" ? customAnswers : {},
      ...(approvalToken ? { approval_token: approvalToken } : {}),
    };

    if (pendingBooking) {
      bookingId = pendingBooking.id;
      await supabase
        .from("bookings")
        .update({
          ...baseBookingData,
          status: initialStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("id", bookingId);
    } else {
      const { data: newBooking, error: insertErr } = await supabase
        .from("bookings")
        .insert({
          ...baseBookingData,
          enrollment_id: cleanEnrollment,
          currency: "INR",
          status: initialStatus,
        })
        .select("id")
        .single();

      if (insertErr || !newBooking) {
        throw new Error(insertErr?.message || "Failed to save booking.");
      }
      bookingId = newBooking.id;
    }

    // 5B. APPROVAL-REQUIRED TICKET PATH — Hold until Admin approves & sends payment email
    if (requiresApproval) {
      if (couponRecord?.id) {
        await supabase
          .from("discount_coupons")
          .update({ used_count: (couponRecord.used_count || 0) + 1 })
          .eq("id", couponRecord.id);
      }
      revalidateAllEventRoutes(targetEvent?.slug);
      return NextResponse.json({
        success: true,
        requiresApproval: true,
        bookingId,
        status: "PENDING_APPROVAL",
        eventId: targetEvent?.id,
        eventTitle: targetEvent?.title,
        passTypeName,
        pricing,
        message: "Application submitted! Waiting for organizer approval before payment.",
      });
    }

    // 6A. FREE / 100% DISCOUNTED RSVP PASS PATH (₹0 — skip Razorpay, confirm & issue pass immediately)
    if (pricing.totalAmount === 0) {
      if (pendingBooking) {
        await supabase
          .from("bookings")
          .update({ status: "CONFIRMED", updated_at: new Date().toISOString() })
          .eq("id", bookingId);
      }

      if (couponRecord?.id) {
        await supabase
          .from("discount_coupons")
          .update({ used_count: (couponRecord.used_count || 0) + 1 })
          .eq("id", couponRecord.id);
      }

      await supabase.from("payments").insert({
        booking_id: bookingId,
        provider: pricing.couponCode ? "coupon_100" : "free_rsvp",
        provider_order_id: `FREE_${Date.now()}`,
        provider_payment_id: `FREE_RSVP_${cleanEnrollment}`,
        amount: 0,
        currency: "INR",
        status: "SUCCESS",
        raw_payload: {
          payment_method: "Free",
          eventId: targetEvent?.id,
          eventTitle: targetEvent?.title,
          passTypeName,
          couponCode: pricing.couponCode,
        },
      });

      if (passType?.id) {
        await supabase
          .from("pass_types")
          .update({
            sold_count: (passType.sold_count || 0) + 1,
            updated_at: new Date().toISOString(),
          })
          .eq("id", passType.id);
      }

      const passCode = generatePassCode();
      const qrToken = generateQrToken();

      const { data: newPass, error: passErr } = await supabase
        .from("passes")
        .insert({
          booking_id: bookingId,
          event_id: targetEvent?.id || null,
          event_title: targetEvent?.title || "AWS Student Builder Group",
          pass_code: passCode,
          qr_token: qrToken,
          attendee_name: cleanName,
          enrollment_id: cleanEnrollment,
          pass_type_name: passTypeName,
          status: "ACTIVE",
          entry_status: "NOT_ENTERED",
        })
        .select("*")
        .single();

      if (passErr || !newPass) {
        throw new Error(passErr?.message || "Failed to issue Free RSVP pass.");
      }

      // Background PDF + Email
      (async () => {
        try {
          const eventDateStr = formatEventDate(targetEvent?.event_date).passFormat;
          const pdfBuffer = await generatePassPdf({
            passCode: newPass.pass_code,
            qrToken: newPass.qr_token,
            attendeeName: newPass.attendee_name,
            enrollmentId: newPass.enrollment_id,
            passTypeName: newPass.pass_type_name,
            eventTitle: targetEvent?.title || "AWS Student Builder Group",
            eventCategory: targetEvent?.category || "AWS Event",
            eventDate: eventDateStr,
            eventTime: targetEvent?.event_time || "9:00 AM Onwards",
            venueName: targetEvent?.venue_name || "LJIET Auditorium",
            venueLocation: targetEvent?.venue_location || "Ahmedabad",
            department: cleanDept,
            mobileNumber: cleanMobile,
            selectedTrack: typeof selectedTrack === "string" ? selectedTrack.trim() : "",
            foodOption: cleanFoodOption || "Not Included",
            baseAmount: pricing.baseAmount,
            discountAmount: pricing.discountAmount,
            couponCode: pricing.couponCode,
            convenienceFee: pricing.convenienceFee,
            taxAmount: pricing.taxAmount,
            taxBreakdown: pricing.taxBreakdown,
            paidAmount: pricing.totalAmount,
            paymentStatus: "Completed",
            txnId: pricing.couponCode ? `COUPON-${pricing.couponCode}` : `FREE-${newPass.pass_code}`,
          });
          const reqOrigin = request.headers.get("origin");
          const baseAppUrl = (
            reqOrigin && !reqOrigin.includes("undefined")
              ? reqOrigin
              : process.env.NEXT_PUBLIC_APP_URL || "https://aws-sbg-ljiet.vercel.app"
          ).replace(/\/+$/, "");

          const emailProvider = getEmailProvider();
          await emailProvider.sendPassEmail({
            toEmail: cleanEmail,
            attendeeName: newPass.attendee_name,
            enrollmentId: newPass.enrollment_id,
            passCode: newPass.pass_code,
            passType: newPass.pass_type_name,
            eventTitle: targetEvent?.title || "AWS Student Builder Group",
            eventDate: eventDateStr,
            eventTime: targetEvent?.event_time || "9:00 AM Onwards",
            venueName: `${targetEvent?.venue_name || "LJIET Auditorium"}, ${targetEvent?.venue_location || "Ahmedabad"}`,
            passUrl: `${baseAppUrl}/pass/${newPass.id}`,
            pdfBuffer,
            pdfFileName: `AWS-SBG-LJIET-${newPass.pass_code}.pdf`,
          });
        } catch (err) {
          console.error("Free RSVP email dispatch error:", err);
        }
      })();

      revalidateAllEventRoutes(targetEvent?.slug);

      return NextResponse.json({
        success: true,
        isFree: true,
        bookingId,
        passId: newPass.id,
        passCode: newPass.pass_code,
        eventId: targetEvent?.id,
        eventTitle: targetEvent?.title,
        passTypeName,
      });
    }

    // 6B. PAID PASS PATH — Create Razorpay Order
    const paymentProvider = getPaymentProvider();
    const receiptId = `rcpt_${cleanEnrollment.replace(/[^A-Z0-9]/g, "")}_${Date.now().toString().slice(-6)}`;

    let orderResult;
    try {
      orderResult = await paymentProvider.createOrder({
        amount: pricing.totalAmount,
        currency: "INR",
        receipt: receiptId,
        notes: {
          bookingId,
          eventId: targetEvent?.id || "",
          eventTitle: targetEvent?.title || "AWS Event",
          enrollmentId: cleanEnrollment,
          studentName: cleanName,
          branch: cleanDept,
          gender: cleanGender || "",
          foodOption: cleanFoodOption || "",
          passTypeId: passType?.id || "",
          passTypeName,
          couponCode: pricing.couponCode || "",
          isEarlyBird: isEarlyBirdBooking ? "true" : "false",
        },
      });
    } catch (orderErr: any) {
      return NextResponse.json(
        { error: `Payment gateway error: ${orderErr.message}` },
        { status: 500 }
      );
    }

    await supabase.from("payments").insert({
      booking_id: bookingId,
      provider: paymentProvider.name,
      provider_order_id: orderResult.orderId,
      amount: pricing.totalAmount,
      currency: "INR",
      status: "CREATED",
      raw_payload: {
        ...(orderResult.rawPayload || {}),
        eventId: targetEvent?.id || null,
        eventTitle: targetEvent?.title || null,
        branch: cleanDept,
        gender: cleanGender,
        foodOption: cleanFoodOption,
        passTypeId: passType?.id || null,
        passTypeName,
        isEarlyBird: isEarlyBirdBooking,
        couponCode: pricing.couponCode,
      },
    });

    return NextResponse.json({
      success: true,
      isFree: false,
      bookingId,
      orderId: orderResult.orderId,
      amount: pricing.totalAmount,
      pricing,
      currency: "INR",
      keyId: orderResult.keyId || process.env.RAZORPAY_KEY_ID || "",
      eventId: targetEvent?.id || null,
      eventTitle: targetEvent?.title || "AWS Student Builder Group",
      passTypeName,
      isEarlyBird: isEarlyBirdBooking,
      attendee: {
        fullName: cleanName,
        enrollmentId: cleanEnrollment,
        email: cleanEmail,
        mobileNumber: cleanMobile,
        department: cleanDept,
        gender: cleanGender,
        foodOption: cleanFoodOption,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "An unexpected error occurred." },
      { status: 500 }
    );
  }
}
