import { NextResponse, after } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import { createBulkBatch, executeBulkBatch, type BulkBatchType } from "@/lib/services/bulk-processor";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";
import { isConsumerWebmailHost } from "@/lib/email/smtp";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TRANSACTIONAL_BULK_LIMIT = 100;
const CONSUMER_SMTP_BULK_LIMIT = 35;

function resolveBaseUrl(request: Request): string {
  const origin = request.headers.get("origin");
  if (origin && !origin.includes("undefined")) return origin.replace(/\/+$/, "");
  const host = request.headers.get("host");
  if (host) {
    const proto = request.headers.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
    return `${proto}://${host}`;
  }
  return (process.env.NEXT_PUBLIC_APP_URL || "https://aws-sbg-ljiet.vercel.app").replace(/\/+$/, "");
}

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const batchId = searchParams.get("batchId");

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ batch: null }, { headers: NO_STORE_HEADERS });
  }

  const supabase = createAdminClient();
  if (batchId) {
    const { data: batch, error } = await supabase
      .from("bulk_batches")
      .select("*")
      .eq("id", batchId)
      .maybeSingle();

    if (error || !batch) {
      return NextResponse.json({ error: "Batch not found." }, { status: 404, headers: NO_STORE_HEADERS });
    }

    const processed =
      batch.batch_type === "BULK_REJECT"
        ? batch.rejected_count
        : (batch.emails_sent_count || 0) + (batch.emails_failed_count || 0);
    const remaining = Math.max(0, (batch.total_selected || 0) - processed);

    return NextResponse.json({ batch, remaining }, { headers: NO_STORE_HEADERS });
  }

  const { data: batches } = await supabase
    .from("bulk_batches")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(20);

  return NextResponse.json({ batches: batches || [] }, { headers: NO_STORE_HEADERS });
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
      action,
      bookingIds,
      selectAllEligible = false,
      eventId = "ALL",
      rejectionReason,
      templateId,
    } = body;

    const supabase = createAdminClient();

    // Detect active SMTP host so consumer Gmail/Outlook sends aren't blasted across 5 parallel sockets
    let activeSmtpHost = process.env.SMTP_HOST || "smtp.gmail.com";
    try {
      const { data: emailCfg } = await supabase
        .from("email_settings")
        .select("host")
        .eq("is_active", true)
        .limit(1)
        .maybeSingle();
      if (emailCfg?.host) activeSmtpHost = emailCfg.host;
    } catch {}

    const consumerSmtp = isConsumerWebmailHost(activeSmtpHost);
    const batchLimit = consumerSmtp ? CONSUMER_SMTP_BULK_LIMIT : TRANSACTIONAL_BULK_LIMIT;

    let targetIds: string[] = Array.isArray(bookingIds) ? [...new Set(bookingIds.filter(Boolean))] : [];

    if (selectAllEligible) {
      let q = supabase.from("bookings").select("id");
      if (eventId && eventId !== "ALL") q = q.eq("event_id", eventId);

      if (action === "bulk_verify_send" || action === "bulk_reject") {
        q = q.in("payment_status", ["PENDING_VERIFICATION", "CLARIFICATION_REQUESTED"]);
      } else if (action === "bulk_send_tickets") {
        q = q.eq("payment_status", "VERIFIED").in("email_status", ["NOT_SENT", "FAILED"]);
      } else if (action === "bulk_retry_failed") {
        q = q.eq("payment_status", "VERIFIED").eq("email_status", "FAILED");
      }

      const { data: rows } = await q.limit(batchLimit);
      targetIds = (rows || []).map((r) => r.id);
    }

    if (targetIds.length > batchLimit) {
      targetIds = targetIds.slice(0, batchLimit);
    }

    if (targetIds.length === 0) {
      return NextResponse.json(
        { error: "No eligible registrations selected for bulk processing." },
        { status: 400 }
      );
    }

    const actionMap: Record<string, BulkBatchType> = {
      bulk_verify_send: "BULK_VERIFY_SEND",
      bulk_reject: "BULK_REJECT",
      bulk_send_tickets: "BULK_SEND_TICKETS",
      bulk_retry_failed: "BULK_RETRY_FAILED",
    };
    const batchType = actionMap[action];
    if (!batchType) {
      return NextResponse.json({ error: "Unsupported bulk action." }, { status: 400 });
    }

    // Keep consumer webmail paced sequentially (1 socket + jitter) to reduce Spam folder triggers
    let concurrency = consumerSmtp ? 1 : 5;
    const paceDelayMs = consumerSmtp ? 650 : 0;
    try {
      const { data: policy } = await supabase
        .from("app_settings")
        .select("value_json")
        .eq("key", "email_retry_policy")
        .maybeSingle();
      if (policy?.value_json?.bulkConcurrency) {
        const configured = Math.min(8, Math.max(1, Number(policy.value_json.bulkConcurrency)));
        concurrency = consumerSmtp ? Math.min(2, configured) : configured;
      }
    } catch {}

    const batchId = await createBulkBatch({
      batchType,
      eventId,
      adminUsername: auth.ctx.username,
      totalSelected: targetIds.length,
    });

    const baseAppUrl = resolveBaseUrl(request);
    const adminActor = {
      adminId: auth.ctx.adminId,
      username: auth.ctx.username,
      role: auth.ctx.role,
      ipAddress: auth.ctx.ipAddress,
    };

    // Execute asynchronously in Next.js `after()` so the HTTP request never blocks
    after(async () => {
      await executeBulkBatch({
        batchId,
        batchType,
        bookingIds: targetIds,
        admin: adminActor,
        baseAppUrl,
        rejectionReason,
        templateId,
        concurrency,
        paceDelayMs,
      });
    });

    return NextResponse.json(
      {
        success: true,
        batchId,
        totalSelected: targetIds.length,
        message:
          targetIds.length >= batchLimit
            ? `Started background job for ${targetIds.length} registration(s) (safe batch cap). Run again if more remain.`
            : `Started background job for ${targetIds.length} registration(s).`,
      },
      { status: 202, headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
