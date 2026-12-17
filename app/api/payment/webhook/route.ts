import { NextResponse, after } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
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
    const rawBody = await request.text();
    const signature = request.headers.get("x-razorpay-signature") || "";

    const paymentProvider = getPaymentProvider();
    const webhookResult = await paymentProvider.parseWebhook(rawBody, signature);

    if (!webhookResult.isValid) {
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
    }

    if (webhookResult.eventType === "payment.captured" && webhookResult.orderId) {
      const supabase = createAdminClient();

      const { data: paymentRecord } = await supabase
        .from("payments")
        .select("*, bookings(*)")
        .eq("provider_order_id", webhookResult.orderId)
        .maybeSingle();

      if (paymentRecord && paymentRecord.status !== "SUCCESS") {
        const booking = paymentRecord.bookings as any;
        const baseAppUrl = resolveAppBaseUrl(request);
        const paymentId = webhookResult.paymentId || paymentRecord.provider_payment_id || "";

        const { alreadyProcessed, pass, targetEvent } =
          await claimAndFulfillVerifiedPayment({
            supabase,
            paymentRecord,
            booking,
            paymentId,
            rawPayload: webhookResult.rawEvent,
            baseAppUrl,
          });

        if (!alreadyProcessed) {
          scheduleBackground(async () => {
            try {
              await dispatchVerifiedPassEmail({
                supabase,
                booking,
                pass,
                paymentRecord,
                targetEvent,
                paymentId: paymentId || `AWS-${pass.pass_code}`,
                baseAppUrl,
              });
            } catch (emailErr) {
              console.error("Webhook email error:", emailErr);
            }
          });
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
