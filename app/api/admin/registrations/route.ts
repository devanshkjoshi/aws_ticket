import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";
import { generateRegistrationCode } from "@/lib/services/registration-ingest";
import { verifyAndSendTicket, deleteRegistrations } from "@/lib/services/registration-workflow";
import { recordAuditLog } from "@/lib/admin/audit";
import { validateIndianMobileNumber } from "@/lib/validators";
import { sanitizePostgrestValue } from "@/lib/security/postgrest";
import { resolveAppBaseUrl } from "@/lib/url";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function resolveBaseUrl(request: Request): string {
  return resolveAppBaseUrl(request);
}

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { registrations: [], total: 0, page: 1, pageSize: 25, totalPages: 1 },
      { headers: NO_STORE_HEADERS }
    );
  }

  try {
    const supabase = createAdminClient();
    const { searchParams } = new URL(request.url);

    const search = (searchParams.get("search") || "").trim();
    const eventId = searchParams.get("eventId") || "ALL";
    const paymentStatus = searchParams.get("paymentStatus") || "ALL";
    const emailStatus = searchParams.get("emailStatus") || "ALL";
    const passCategory = searchParams.get("passCategory") || "ALL";
    const source = searchParams.get("source") || "ALL";
    const dateFrom = searchParams.get("dateFrom") || "";
    const dateTo = searchParams.get("dateTo") || "";
    const bucket = searchParams.get("bucket") || "all";

    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const pageSize = Math.min(100, Math.max(5, parseInt(searchParams.get("pageSize") || "25", 10) || 25));
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = supabase
      .from("bookings")
      .select(
        `
        id, event_id, pass_type_id, registration_code, registration_source,
        full_name, enrollment_id, college_institution, department, year_semester,
        mobile_number, email, pass_category, num_passes, amount, currency, status,
        payment_status, ticket_status, email_status,
        upi_transaction_id, payment_screenshot_url, custom_answers_json,
        verified_by_name, verified_at, rejected_by, rejected_at, rejection_reason,
        clarification_note, internal_notes, submitted_at, created_at, updated_at,
        events(id, title, slug, event_date, venue_name),
        pass_types(id, name),
        passes(id, pass_code, status, entry_status, entered_at, pass_type_name),
        payments(id, provider, provider_payment_id, upi_reference, screenshot_url, verification_status, verified_by, verified_at, status)
        `,
        { count: "exact" }
      )
      .order("created_at", { ascending: false });

    if (eventId && eventId !== "ALL") {
      query = query.eq("event_id", eventId);
    }

    // Section buckets
    if (bucket === "pending_verification") {
      query = query.in("payment_status", ["PENDING_VERIFICATION", "CLARIFICATION_REQUESTED"]);
    } else if (bucket === "verified") {
      query = query.eq("payment_status", "VERIFIED");
    } else if (bucket === "rejected") {
      query = query.eq("payment_status", "REJECTED");
    } else if (bucket === "mail_sent") {
      query = query.in("email_status", ["SENT", "DELIVERED"]);
    } else if (bucket === "failed_emails") {
      query = query.eq("email_status", "FAILED");
    }

    if (paymentStatus && paymentStatus !== "ALL") {
      query = query.eq("payment_status", paymentStatus);
    }
    if (emailStatus && emailStatus !== "ALL") {
      query = query.eq("email_status", emailStatus);
    }
    if (passCategory && passCategory !== "ALL") {
      query = query.ilike("pass_category", passCategory);
    }
    if (source && source !== "ALL") {
      query = query.eq("registration_source", source);
    }
    if (dateFrom) {
      query = query.gte("created_at", `${dateFrom}T00:00:00.000Z`);
    }
    if (dateTo) {
      query = query.lte("created_at", `${dateTo}T23:59:59.999Z`);
    }

    if (search) {
      const safeSearch = sanitizePostgrestValue(search);
      if (safeSearch) {
        query = query.or(
          `full_name.ilike.%${safeSearch}%,email.ilike.%${safeSearch}%,enrollment_id.ilike.%${safeSearch}%,registration_code.ilike.%${safeSearch}%,upi_transaction_id.ilike.%${safeSearch}%,mobile_number.ilike.%${safeSearch}%`
        );
      }
    }

    const { data, count, error } = await query.range(from, to);

    if (error) {
      return NextResponse.json(
        { error: error.message, registrations: [], total: 0, page, pageSize, totalPages: 1 },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const total = count || 0;
    return NextResponse.json(
      {
        registrations: data || [],
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to load registrations." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 500 });
  }

  try {
    const body = await request.json();
    const {
      eventId,
      passTypeId,
      fullName,
      email,
      mobileNumber = "",
      enrollmentId = "",
      collegeInstitution = "LJIET",
      department = "Computer Engineering",
      yearSemester = "1st Year",
      passCategory = "Builder Pass",
      numPasses = 1,
      amount = 0,
      paymentMode = "UPI",
      upiTransactionId = "",
      paymentScreenshotUrl = "",
      verifyAndSendNow = false,
    } = body;

    const cleanName = String(fullName || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!eventId || !cleanName || !cleanEmail) {
      return NextResponse.json(
        { error: "Event, Full Name, and Email Address are required." },
        { status: 400 }
      );
    }

    let cleanMobile = String(mobileNumber || "").trim();
    if (cleanMobile) {
      const mCheck = validateIndianMobileNumber(cleanMobile);
      cleanMobile = mCheck.isValid ? mCheck.cleanNumber : cleanMobile.replace(/[^\d+]/g, "").slice(0, 15);
    } else {
      cleanMobile = "0000000000";
    }

    const supabase = createAdminClient();

    // Prevent duplicate email within the same event
    const { data: dupEmail } = await supabase
      .from("bookings")
      .select("id, registration_code")
      .eq("event_id", eventId)
      .ilike("email", cleanEmail)
      .maybeSingle();

    if (dupEmail) {
      return NextResponse.json(
        { error: `${cleanEmail} is already registered for this event (${dupEmail.registration_code || dupEmail.id}).` },
        { status: 409 }
      );
    }

    const registrationCode = generateRegistrationCode();
    const resolvedEnrollment = String(enrollmentId || "").trim().toUpperCase() || registrationCode;
    const cleanUpi = String(upiTransactionId || "").trim() || null;
    const numericAmount = Math.max(0, Number(amount || 0));

    const { data: inserted, error: insertErr } = await supabase
      .from("bookings")
      .insert({
        event_id: eventId,
        pass_type_id: passTypeId || null,
        registration_code: registrationCode,
        registration_source: "ADMIN_MANUAL",
        full_name: cleanName,
        enrollment_id: resolvedEnrollment,
        college_institution: String(collegeInstitution || "LJIET").trim(),
        department: String(department || "Computer Engineering").trim(),
        year_semester: String(yearSemester || "1st Year").trim(),
        mobile_number: cleanMobile,
        email: cleanEmail,
        pass_category: String(passCategory || "Builder Pass").trim(),
        num_passes: Math.max(1, Number(numPasses || 1)),
        amount: numericAmount,
        base_amount: numericAmount,
        currency: "INR",
        status: "PENDING",
        payment_status: "PENDING_VERIFICATION",
        ticket_status: "NOT_GENERATED",
        email_status: "NOT_SENT",
        upi_transaction_id: cleanUpi,
        payment_screenshot_url: String(paymentScreenshotUrl || "").trim() || null,
        submitted_at: new Date().toISOString(),
        raw_submission_json: {
          source: "ADMIN_MANUAL",
          paymentMode,
          enteredBy: auth.ctx.username,
        },
      })
      .select("*")
      .single();

    if (insertErr || !inserted) {
      return NextResponse.json(
        { error: insertErr?.message || "Failed to create manual registration." },
        { status: 400 }
      );
    }

    await supabase.from("payments").insert({
      booking_id: inserted.id,
      provider: String(paymentMode).toLowerCase() === "cash" ? "manual_cash" : "manual_upi",
      provider_order_id: `MANUAL_${registrationCode}`,
      provider_payment_id: cleanUpi,
      amount: numericAmount,
      currency: "INR",
      status: "CREATED",
      verification_status: "PENDING_VERIFICATION",
      upi_reference: cleanUpi,
      screenshot_url: String(paymentScreenshotUrl || "").trim() || null,
      raw_payload: { payment_method: paymentMode, created_by: auth.ctx.username },
    });

    void recordAuditLog({
      adminId: auth.ctx.adminId,
      adminUsername: auth.ctx.username,
      adminRole: auth.ctx.role,
      action: "MANUAL_REGISTRATION_CREATED",
      entityType: "registration",
      entityId: inserted.id,
      eventId,
      afterState: { registration_code: registrationCode, email: cleanEmail, amount: numericAmount },
      ipAddress: auth.ctx.ipAddress,
    });

    if (verifyAndSendNow) {
      const baseAppUrl = resolveBaseUrl(request);
      const verifyResult = await verifyAndSendTicket({
        bookingId: inserted.id,
        admin: {
          adminId: auth.ctx.adminId,
          username: auth.ctx.username,
          role: auth.ctx.role,
          ipAddress: auth.ctx.ipAddress,
        },
        baseAppUrl,
      });

      return NextResponse.json(
        {
          success: true,
          registration: inserted,
          verifyResult,
          message: verifyResult.emailSent
            ? `Manual registration ${registrationCode} created, verified, and ticket emailed to ${cleanEmail}!`
            : `Manual registration ${registrationCode} verified & ticket issued (${verifyResult.pass?.pass_code}), but email failed: ${verifyResult.error}`,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        registration: inserted,
        message: `Manual registration ${registrationCode} saved to Pending Verification.`,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Manual entry failed." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 500 });
  }

  try {
    const body = await request.json();
    const bookingIds: string[] = Array.isArray(body?.bookingIds) ? body.bookingIds : [];
    const res = await deleteRegistrations({
      bookingIds,
      admin: {
        adminId: auth.ctx.adminId,
        username: auth.ctx.username,
        role: auth.ctx.role,
        ipAddress: auth.ctx.ipAddress,
      },
    });
    return NextResponse.json(res, {
      status: res.success ? 200 : 400,
      headers: NO_STORE_HEADERS,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to delete selected attendees." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
