import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { validateIndianMobileNumber } from "@/lib/validators";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";

export async function POST(request: Request) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const body = await request.json();
    const {
      fullName,
      email,
      password,
      enrollmentId = "",
      department = "",
      mobileNumber = "",
      defaultGender = "Male",
    } = body;

    if (!fullName || !email || !password) {
      return NextResponse.json(
        { error: "Full Name, Email, and Password are required." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (String(password).length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters long." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    let cleanMobile = "";
    if (mobileNumber && String(mobileNumber).trim()) {
      const mCheck = validateIndianMobileNumber(String(mobileNumber));
      if (!mCheck.isValid) {
        return NextResponse.json(
          { error: mCheck.error || "Invalid mobile number." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      cleanMobile = mCheck.cleanNumber;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const cleanName = String(fullName).trim();
    const cleanEnrollment = String(enrollmentId).trim().toUpperCase();
    const cleanDept = String(department).trim();

    const supabase = createAdminClient();

    const { data: userRes, error: createErr } = await supabase.auth.admin.createUser({
      email: cleanEmail,
      password: String(password),
      email_confirm: true,
      user_metadata: {
        full_name: cleanName,
      },
    });

    if (createErr || !userRes?.user) {
      const msg = createErr?.message || "Failed to create account.";
      const status = msg.toLowerCase().includes("already") ? 409 : 400;
      return NextResponse.json({ error: msg }, { status, headers: NO_STORE_HEADERS });
    }

    await supabase.from("attendee_profiles").upsert(
      {
        user_id: userRes.user.id,
        full_name: cleanName,
        enrollment_id: cleanEnrollment,
        department: cleanDept,
        mobile_number: cleanMobile,
        email: cleanEmail,
        default_gender: defaultGender || "Male",
        default_food_option: "Regular",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    // Link any previous guest bookings made with the same email
    await supabase
      .from("bookings")
      .update({ user_id: userRes.user.id })
      .is("user_id", null)
      .ilike("email", cleanEmail);

    return NextResponse.json(
      {
        success: true,
        userId: userRes.user.id,
        email: cleanEmail,
        message: "Account created successfully!",
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to create account." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
