import { NextResponse } from "next/server";
import crypto from "crypto";
import { requireAdminContext } from "@/lib/admin/session";

export async function POST(request: Request) {
  try {
    if (process.env.NODE_ENV === "production" && process.env.ENABLE_SANDBOX_CHECKOUT !== "true") {
      const auth = await requireAdminContext(request);
      if (!auth.ok) {
        return NextResponse.json(
          { success: false, error: "Sandbox payment verification endpoint is disabled in production." },
          { status: 403 }
        );
      }
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keySecret) {
      return NextResponse.json(
        { success: false, error: "Server configuration error: RAZORPAY_KEY_SECRET is missing." },
        { status: 500 }
      );
    }

    let body: any = {};
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    // Support both standard field names and razorpay callback field names
    const order_id = body.order_id || body.razorpay_order_id || body.orderId;
    const payment_id = body.payment_id || body.razorpay_payment_id || body.paymentId;
    const signature = body.signature || body.razorpay_signature;

    // Missing fields validation
    if (!order_id || !payment_id || !signature) {
      return NextResponse.json(
        {
          success: false,
          error: "Missing required fields: order_id, payment_id, and signature must be provided.",
        },
        { status: 400 }
      );
    }

    // Algorithm: HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET)
    const generatedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${order_id}|${payment_id}`)
      .digest("hex");

    // Compare generated signature with razorpay_signature using timingSafeEqual
    const isSignatureValid =
      generatedSignature.length === signature.length &&
      crypto.timingSafeEqual(
        Buffer.from(generatedSignature, "utf-8"),
        Buffer.from(signature, "utf-8")
      );

    if (!isSignatureValid) {
      return NextResponse.json(
        {
          success: false,
          error: "Payment verification failed: Signature mismatch.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Payment verified successfully",
      order_id,
      payment_id,
    });
  } catch (err: any) {
    console.error("Payment verification error:", err);
    return NextResponse.json(
      {
        success: false,
        error: err.message || "An unexpected error occurred during payment verification.",
      },
      { status: 500 }
    );
  }
}
