import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { validateIndianMobileNumber } from "@/lib/validators";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ authenticated: false }, { headers: NO_STORE_HEADERS });
    }

    const authClient = await createClient();
    const {
      data: { user },
      error: authErr,
    } = await authClient.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json({ authenticated: false }, { headers: NO_STORE_HEADERS });
    }

    const admin = createAdminClient();
    const { data: profile } = await admin
      .from("attendee_profiles")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    const userEmail = (user.email || "").toLowerCase();
    const filterExpr = userEmail
      ? `user_id.eq.${user.id},email.ilike.${userEmail}`
      : `user_id.eq.${user.id}`;

    const { data: bookings } = await admin
      .from("bookings")
      .select(
        "id, event_id, full_name, enrollment_id, department, mobile_number, email, food_option, selected_track, base_amount, discount_amount, coupon_code, convenience_fee, tax_amount, tax_breakdown_json, approval_token, amount, status, created_at, events(id, slug, title, category, event_date, event_time, venue_name, venue_location), passes(id, pass_code, qr_token, status, entry_status, pass_type_name, event_title), payments(provider_payment_id, provider_order_id, created_at)"
      )
      .or(filterExpr)
      .order("created_at", { ascending: false });

    return NextResponse.json(
      {
        authenticated: true,
        user: {
          id: user.id,
          email: user.email,
        },
        profile: profile || {
          user_id: user.id,
          full_name: (user.user_metadata?.full_name as string) || "",
          enrollment_id: "",
          department: "",
          mobile_number: "",
          email: user.email || "",
          default_gender: "Male",
          default_food_option: "Regular",
        },
        bookings: bookings || [],
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { authenticated: false, error: err.message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const authClient = await createClient();
    const {
      data: { user },
    } = await authClient.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to update your profile." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const body = await request.json();
    const {
      fullName,
      enrollmentId,
      department,
      mobileNumber,
      defaultGender = "Male",
      defaultFoodOption = "Regular",
    } = body;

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

    const admin = createAdminClient();
    const { data: saved, error } = await admin
      .from("attendee_profiles")
      .upsert(
        {
          user_id: user.id,
          full_name: String(fullName || "").trim(),
          enrollment_id: String(enrollmentId || "").trim().toUpperCase(),
          department: String(department || "").trim(),
          mobile_number: cleanMobile,
          email: (user.email || "").toLowerCase(),
          default_gender: defaultGender || "Male",
          default_food_option: defaultFoodOption || "Regular",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      )
      .select("*")
      .single();

    if (error) {
      throw new Error(error.message);
    }

    return NextResponse.json(
      { success: true, profile: saved, message: "Profile saved successfully!" },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to update profile." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE() {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Database not configured." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const authClient = await createClient();
    const {
      data: { user },
    } = await authClient.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to delete your account." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const admin = createAdminClient();

    // Preserve event attendance/payment logs while detaching user account ownership
    await admin
      .from("bookings")
      .update({ user_id: null, updated_at: new Date().toISOString() })
      .eq("user_id", user.id);

    await admin.from("attendee_profiles").delete().eq("user_id", user.id);

    const { error: delErr } = await admin.auth.admin.deleteUser(user.id);
    if (delErr) {
      throw new Error(delErr.message || "Failed to delete user account.");
    }

    await authClient.auth.signOut().catch(() => {});

    return NextResponse.json(
      { success: true, message: "Your account has been permanently deleted." },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to delete account." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
