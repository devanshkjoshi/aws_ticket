import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { requireAdminContext } from "@/lib/admin/session";

export async function POST(request: Request) {
  try {
    if (process.env.NODE_ENV === "production" && process.env.ENABLE_SANDBOX_CHECKOUT !== "true") {
      const auth = await requireAdminContext(request);
      if (!auth.ok) {
        return NextResponse.json(
          { error: "Sandbox order endpoint is disabled in production." },
          { status: 403 }
        );
      }
    }

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      return NextResponse.json(
        { error: "Razorpay credentials are not configured on the server." },
        { status: 401 }
      );
    }

    let body: any = {};
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const { amount, currency = "INR", receipt, notes } = body;

    // Validate amount
    if (amount === undefined || amount === null || typeof amount !== "number" || isNaN(amount)) {
      return NextResponse.json(
        { error: "Valid amount in paise is required." },
        { status: 400 }
      );
    }

    // Minimum amount: 100 paise
    if (amount < 100) {
      return NextResponse.json(
        { error: "Invalid amount. Minimum amount is 100 paise (₹1)." },
        { status: 400 }
      );
    }

    const razorpay = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });

    const orderOptions = {
      amount: Math.round(amount),
      currency: currency.toUpperCase(),
      receipt: receipt || `rcpt_${Date.now().toString().slice(-8)}`,
      ...(notes ? { notes } : {}),
    };

    const order = await razorpay.orders.create(orderOptions);

    return NextResponse.json({
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      receipt: order.receipt,
      key_id: keyId,
    });
  } catch (err: any) {
    console.error("Razorpay create-order error:", err);

    // Handle authentication / unauthorized errors from Razorpay API
    if (
      err.statusCode === 401 ||
      err.status === 401 ||
      err.error?.code === "BAD_REQUEST_ERROR" && err.error?.description?.toLowerCase().includes("auth")
    ) {
      return NextResponse.json(
        { error: err.error?.description || "Authentication failed with Razorpay." },
        { status: 401 }
      );
    }

    return NextResponse.json(
      {
        error:
          err.error?.description ||
          err.message ||
          "Failed to create order with Razorpay API.",
      },
      { status: 500 }
    );
  }
}
