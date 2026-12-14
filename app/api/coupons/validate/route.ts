import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";
import { calculateOrderPricing } from "@/lib/pricing";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { code, eventId, basePrice = 0 } = body;

    if (!code || !String(code).trim()) {
      return NextResponse.json(
        { valid: false, error: "Please enter a coupon code." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const cleanCode = String(code).trim().toUpperCase();

    if (!isSupabaseConfigured()) {
      if (cleanCode === "AWSSBG20") {
        const pricing = calculateOrderPricing({
          basePrice: Number(basePrice),
          coupon: { code: "AWSSBG20", discountType: "PERCENT", discountValue: 20 },
        });
        return NextResponse.json(
          {
            valid: true,
            coupon: { code: "AWSSBG20", discountType: "PERCENT", discountValue: 20, minAmount: 0 },
            discountAmount: pricing.discountAmount,
            message: "20% AWS community discount applied!",
          },
          { headers: NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(
        { valid: false, error: "Invalid coupon code." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const supabase = createAdminClient();
    const { data: coupons, error } = await supabase
      .from("discount_coupons")
      .select("*")
      .ilike("code", cleanCode)
      .eq("is_active", true);

    if (error || !coupons || coupons.length === 0) {
      return NextResponse.json(
        { valid: false, error: "Invalid or inactive coupon code." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    // Prefer event-specific coupon over global coupon
    const matched =
      coupons.find((c: any) => eventId && c.event_id === eventId) ||
      coupons.find((c: any) => !c.event_id);

    if (!matched) {
      return NextResponse.json(
        { valid: false, error: "This coupon is not valid for the selected event." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (matched.expires_at && new Date(matched.expires_at) < new Date()) {
      return NextResponse.json(
        { valid: false, error: "This coupon code has expired." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (Number(matched.max_uses) > 0 && Number(matched.used_count) >= Number(matched.max_uses)) {
      return NextResponse.json(
        { valid: false, error: "Coupon usage limit has been reached." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const minReq = Number(matched.min_amount || 0);
    if (Number(basePrice) < minReq) {
      return NextResponse.json(
        { valid: false, error: `Minimum ticket price of ₹${minReq} required for this coupon.` },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const couponInput = {
      code: matched.code,
      discountType: matched.discount_type as "PERCENT" | "FIXED",
      discountValue: Number(matched.discount_value),
      minAmount: minReq,
    };

    const preview = calculateOrderPricing({
      basePrice: Number(basePrice),
      coupon: couponInput,
    });

    return NextResponse.json(
      {
        valid: true,
        coupon: couponInput,
        discountAmount: preview.discountAmount,
        message:
          couponInput.discountType === "PERCENT"
            ? `${couponInput.discountValue}% discount applied (-₹${preview.discountAmount})`
            : `₹${preview.discountAmount} discount applied!`,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { valid: false, error: err.message || "Failed to validate coupon." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
