import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { verifyWebhookAuth } from "@/lib/security/webhook-auth";

export const dynamic = "force-dynamic";

/**
 * Email Delivery Provider Webhook (e.g. AWS SES / Mailgun / Postmark / SendGrid / Resend)
 * Distinguishes SMTP acceptance (`ACCEPTED` / `SENT`) from confirmed delivery (`DELIVERED`) or bounce (`BOUNCED`).
 */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 500 });
  }

  const expectedSecret = process.env.EMAIL_WEBHOOK_SECRET || "";
  if (!expectedSecret) {
    return NextResponse.json(
      { error: "EMAIL_WEBHOOK_SECRET is not configured on the server." },
      { status: 503 }
    );
  }

  const rawBody = await request.text();
  const isAuthed = verifyWebhookAuth({
    rawBody,
    providedSecret:
      request.headers.get("x-webhook-secret") || request.headers.get("authorization"),
    providedSignature: request.headers.get("x-webhook-signature"),
    expectedSecret,
  });

  if (!isAuthed) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const messageId = String(payload?.messageId || payload?.providerMessageId || "").trim();
  const eventType = String(payload?.event || payload?.status || "").toUpperCase();
  if (!messageId || !eventType) {
    return NextResponse.json({ error: "messageId and event are required." }, { status: 400 });
  }

  const supabase = createAdminClient();
  const nowIso = new Date().toISOString();

  const isDelivered = eventType === "DELIVERED" || eventType === "DELIVERY";
  const isBounced = eventType === "BOUNCED" || eventType === "BOUNCE" || eventType === "FAILED";

  if (!isDelivered && !isBounced) {
    return NextResponse.json({ success: true, ignored: true });
  }

  const { data: job } = await supabase
    .from("email_jobs")
    .select("*")
    .eq("provider_message_id", messageId)
    .maybeSingle();

  if (job) {
    await supabase
      .from("email_jobs")
      .update({
        status: isDelivered ? "DELIVERED" : "FAILED",
        delivered_at: isDelivered ? nowIso : job.delivered_at,
        last_error: isBounced ? payload?.reason || "Bounced by provider" : job.last_error,
        provider_response: { ...(job.provider_response || {}), webhookEvent: payload },
        updated_at: nowIso,
      })
      .eq("id", job.id);

    await supabase
      .from("bookings")
      .update({
        email_status: isDelivered ? "DELIVERED" : "FAILED",
        updated_at: nowIso,
      })
      .eq("id", job.booking_id);
  }

  await supabase
    .from("email_logs")
    .update({
      status: isDelivered ? "DELIVERED" : "BOUNCED",
      delivery_status: isDelivered ? "DELIVERED" : "BOUNCED",
      provider_response: payload,
      error_message: isBounced ? payload?.reason || "Bounced by provider" : null,
    })
    .eq("provider_message_id", messageId);

  return NextResponse.json({ success: true, messageId, status: isDelivered ? "DELIVERED" : "BOUNCED" });
}
