import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { verifyWebhookAuth } from "@/lib/security/webhook-auth";
import { ingestRegistration } from "@/lib/services/registration-ingest";
import { recordAuditLog } from "@/lib/admin/audit";

export const dynamic = "force-dynamic";

interface IncomingSubmission {
  responseId?: string;
  submittedAt?: string;
  answers?: Record<string, any>;
}

export async function POST(request: Request) {
  const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const rl = checkRateLimit(`webhook:google-forms:${clientIp}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Retry later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 500 });
  }

  let rawBody = "";
  let payload: any = null;
  try {
    rawBody = await request.text();
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const googleFormId = String(payload?.googleFormId || payload?.formId || "").trim();
  if (!googleFormId) {
    return NextResponse.json({ error: "googleFormId is required." }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: form, error: formErr } = await supabase
    .from("registration_forms")
    .select("*")
    .eq("google_form_id", googleFormId)
    .maybeSingle();

  if (formErr || !form) {
    return NextResponse.json(
      { error: `No registered form found for Google Form ID '${googleFormId}'.` },
      { status: 404 }
    );
  }

  if (!form.is_active) {
    return NextResponse.json(
      { error: "This Google Form integration is currently paused." },
      { status: 403 }
    );
  }

  const providedSecret =
    request.headers.get("x-webhook-secret") ||
    request.headers.get("authorization") ||
    payload?.webhookSecret ||
    null;
  const providedSignature = request.headers.get("x-webhook-signature") || null;

  const isFormAuthed = verifyWebhookAuth({
    rawBody,
    providedSecret,
    providedSignature,
    expectedSecret: form.webhook_secret,
  });

  const globalSecret = process.env.GOOGLE_FORMS_WEBHOOK_SECRET || "";
  const isGlobalAuthed = globalSecret
    ? verifyWebhookAuth({
        rawBody,
        providedSecret,
        providedSignature,
        expectedSecret: globalSecret,
      })
    : false;

  if (!isFormAuthed && !isGlobalAuthed) {
    return NextResponse.json({ error: "Invalid webhook authentication." }, { status: 401 });
  }

  const submissions: IncomingSubmission[] = Array.isArray(payload?.submissions)
    ? payload.submissions
    : [
        {
          responseId: payload?.responseId,
          submittedAt: payload?.submittedAt,
          answers: payload?.answers || payload?.fields || {},
        },
      ];

  let inserted = 0;
  let skippedDuplicates = 0;
  let failed = 0;
  const results: Array<{ responseId?: string; status: string; registrationCode?: string; reason?: string }> = [];

  for (const sub of submissions) {
    const res = await ingestRegistration({
      eventId: form.event_id,
      source: "GOOGLE_FORM",
      sourceFormId: form.id,
      googleResponseId: sub.responseId ? String(sub.responseId).trim() : null,
      submittedAt: sub.submittedAt || null,
      rawFields: sub.answers || {},
      fieldMapping: (form.field_mapping_json as Record<string, string>) || {},
      defaultPassCategory: form.default_pass_category || undefined,
      defaultAmount: Number(form.default_amount || 0),
    });

    if (res.status === "INSERTED") inserted++;
    else if (res.status === "SKIPPED_DUPLICATE") skippedDuplicates++;
    else failed++;

    results.push({
      responseId: sub.responseId,
      status: res.status,
      registrationCode: res.registrationCode,
      reason: res.reason,
    });
  }

  const syncStatus = failed > 0 && inserted === 0 ? "FAILED" : failed > 0 ? "PARTIAL" : "SUCCESS";
  const nowIso = new Date().toISOString();
  const failureSummary = results
    .filter((r) => r.status === "FAILED" && r.reason)
    .map((r) => r.reason)
    .slice(0, 3)
    .join(" | ");

  await supabase
    .from("registration_forms")
    .update({
      last_synced_at: nowIso,
      last_sync_status: syncStatus,
      last_sync_error: failed > 0 ? failureSummary || `${failed} submission(s) failed validation.` : null,
      total_synced_count: (form.total_synced_count || 0) + inserted,
      updated_at: nowIso,
    })
    .eq("id", form.id);

  await supabase.from("sync_logs").insert({
    form_id: form.id,
    event_id: form.event_id,
    sync_type: payload?.syncType === "MANUAL_SYNC" ? "MANUAL_SYNC" : "WEBHOOK",
    status: syncStatus,
    records_received: submissions.length,
    records_inserted: inserted,
    records_skipped_duplicate: skippedDuplicates,
    records_failed: failed,
    error_message: failed > 0 ? failureSummary || `${failed} submission(s) failed.` : null,
    request_id: request.headers.get("x-request-id") || null,
    triggered_by: "google_apps_script",
  });

  if (inserted > 0) {
    await recordAuditLog({
      adminUsername: "google_forms_webhook",
      adminRole: "system",
      action: "GOOGLE_FORM_SYNC",
      entityType: "registration_form",
      entityId: form.id,
      eventId: form.event_id,
      details: {
        googleFormId,
        received: submissions.length,
        inserted,
        skippedDuplicates,
        failed,
      },
      ipAddress: clientIp,
    });
  }

  return NextResponse.json({
    success: true,
    syncStatus,
    received: submissions.length,
    inserted,
    skippedDuplicates,
    failed,
    results,
  });
}
