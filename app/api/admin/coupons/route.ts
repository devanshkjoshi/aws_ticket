import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: NextRequest) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ coupons: [] }, { headers: NO_STORE_HEADERS });
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("discount_coupons")
    .select("*, events(id, title)")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json({ success: true, coupons: data || [] }, { headers: NO_STORE_HEADERS });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const {
      code,
      eventId = null,
      discountType = "PERCENT",
      discountValue,
      minAmount = 0,
      maxUses = 0,
      expiresAt = null,
    } = body;

    if (!code || !String(code).trim()) {
      return NextResponse.json({ error: "Coupon code is required." }, { status: 400 });
    }

    const cleanCode = String(code).trim().toUpperCase().replace(/\s+/g, "");
    const cleanVal = Math.max(0, Number(discountValue || 0));

    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("discount_coupons")
      .insert({
        code: cleanCode,
        event_id: eventId || null,
        discount_type: discountType === "FIXED" ? "FIXED" : "PERCENT",
        discount_value: cleanVal,
        min_amount: Math.max(0, Number(minAmount || 0)),
        max_uses: Math.max(0, Number(maxUses || 0)),
        expires_at: expiresAt || null,
        is_active: true,
      })
      .select("*, events(id, title)")
      .single();

    if (error) throw new Error(error.message);

    return NextResponse.json({ success: true, coupon: data }, { headers: NO_STORE_HEADERS });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to create coupon." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const { id, isActive } = body;
    if (!id) {
      return NextResponse.json({ error: "Coupon ID is required." }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("discount_coupons")
      .update({ is_active: Boolean(isActive), updated_at: new Date().toISOString() })
      .eq("id", id)
      .select("*")
      .single();

    if (error) throw new Error(error.message);
    return NextResponse.json({ success: true, coupon: data }, { headers: NO_STORE_HEADERS });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Coupon ID required." }, { status: 400 });

    const supabase = createAdminClient();
    const { error } = await supabase.from("discount_coupons").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
