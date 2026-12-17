import { NextResponse, after } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { getPaymentProvider } from "@/lib/payments";
import { resolveAppBaseUrl } from "@/lib/url";
import {
  claimAndFulfillVerifiedPayment,
  dispatchVerifiedPassEmail,
} from "@/lib/services/payment-fulfillment";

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

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { orderId, paymentId, signature } = body;

    if (!orderId || !paymentId || !signature) {
      return NextResponse.json(
        { error: "Missing required payment verification fields." },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured." },
        { status: 503 }
      );
    }

    const supabase = createAdminClient();

    const { data: paymentRecord, error: payErr } = await supabase
      .from("payments")
      .select("*, bookings(*)")
      .eq("provider_order_id", orderId)
      .maybeSingle();

    if (payErr || !paymentRecord) {
      return NextResponse.json(
        { error: "Payment record not found." },
        { status: 404 }
      );
    }

    const booking = paymentRecord.bookings as any;

    if (paymentRecord.status === "SUCCESS") {
      const { data: existingPass } = await supabase
        .from("passes")
        .select("*")
        .eq("booking_id", booking.id)
        .maybeSingle();

      if (existingPass) {
        return NextResponse.json({
          success: true,
          passId: existingPass.id,
          passCode: existingPass.pass_code,
          message: "Payment already verified.",
        });
      }
    }

    const paymentProvider = getPaymentProvider();
    const verification = await paymentProvider.verifyPayment({
      orderId,
      paymentId,
      signature,
    });

    if (!verification.verified || verification.status !== "SUCCESS") {
      await supabase
        .from("payments")
        .update({
          status: "FAILED",
          provider_payment_id: paymentId,
          provider_signature: signature,
          updated_at: new Date().toISOString(),
        })
        .eq("id", paymentRecord.id);

      return NextResponse.json(
        { error: verification.errorMessage || "Payment verification failed." },
        { status: 400 }
      );
    }

    const baseAppUrl = resolveAppBaseUrl(request);
    const { alreadyProcessed, pass: targetPass, targetEvent } =
      await claimAndFulfillVerifiedPayment({
        supabase,
        paymentRecord,
        booking,
        paymentId,
        providerSignature: signature,
        baseAppUrl,
      });

    if (!alreadyProcessed) {
      scheduleBackground(async () => {
        try {
          await dispatchVerifiedPassEmail({
            supabase,
            booking,
            pass: targetPass,
            paymentRecord,
            targetEvent,
            paymentId,
            baseAppUrl,
          });
        } catch (emailErr) {
          console.error("Pass email dispatch error (background):", emailErr);
        }
      });
    }

    return NextResponse.json({
      success: true,
      passId: targetPass.id,
      passCode: targetPass.pass_code,
      message: alreadyProcessed ? "Payment already verified." : "Pass issued successfully.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Payment verification failed." },
      { status: 500 }
    );
  }
}
