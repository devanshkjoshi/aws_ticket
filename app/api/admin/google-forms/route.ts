import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import { generateWebhookSecret } from "@/lib/security/webhook-auth";
import {
  generateGoogleAppsScriptSnippet,
  generateGoogleSheetAppsScriptSnippet,
} from "@/lib/services/google-apps-script";
import {
  extractGoogleSourceId,
  parseGoogleSheetUrl,
} from "@/lib/services/google-sheet";
import { ingestRegistration } from "@/lib/services/registration-ingest";
import { recordAuditLog } from "@/lib/admin/audit";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";

export const dynamic = "force-dynamic";

function resolveWebhookUrl(request: Request): string {
  const host = request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || (host?.includes("localhost") ? "http" : "https");
  const base =
    host && !host.includes("undefined")
      ? `${proto}://${host}`
      : (process.env.NEXT_PUBLIC_APP_URL || "https://aws-sbg-ljiet.vercel.app").replace(/\/+$/, "");
  return `${base}/api/webhooks/google-forms`;
}

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { forms: [], syncLogs: [], webhookUrl: resolveWebhookUrl(request) },
      { headers: NO_STORE_HEADERS }
    );
  }

  try {
    const supabase = createAdminClient();
    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get("eventId");

    let formsQuery = supabase
      .from("registration_forms")
      .select("*, events(id, title, slug)")
      .order("created_at", { ascending: false });
    if (eventId && eventId !== "ALL") {
      formsQuery = formsQuery.eq("event_id", eventId);
    }

    const { data: forms, error: formsErr } = await formsQuery;
    if (formsErr) {
      return NextResponse.json(
        {
          forms: [],
          syncLogs: [],
          migrationRequired: true,
          error: formsErr.message,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    let logsQuery = supabase
      .from("sync_logs")
      .select("*, registration_forms(name, google_form_id), events(title)")
      .order("created_at", { ascending: false })
      .limit(40);
    if (eventId && eventId !== "ALL") {
      logsQuery = logsQuery.eq("event_id", eventId);
    }

    const { data: syncLogs } = await logsQuery;
    const webhookUrl = resolveWebhookUrl(request);

    const enrichedForms = (forms || []).map((f: any) => {
      const sheetRef = parseGoogleSheetUrl(f.google_form_url || "");
      return {
        ...f,
        webhookUrl,
        appsScript: generateGoogleAppsScriptSnippet({
          webhookUrl,
          googleFormId: f.google_form_id,
          webhookSecret: f.webhook_secret,
        }),
        sheetAppsScript: generateGoogleSheetAppsScriptSnippet({
          webhookUrl,
          spreadsheetId: sheetRef?.spreadsheetId || f.google_form_id,
          sheetGid: sheetRef?.gid || "721793727",
          webhookSecret: f.webhook_secret,
        }),
      };
    });

    return NextResponse.json(
      {
        forms: enrichedForms,
        syncLogs: syncLogs || [],
        webhookUrl,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 500 });
  }

  try {
    const body = await request.json();
    const supabase = createAdminClient();

    // Action: Manual Sync (import/test submissions directly from Admin UI)
    if (body.action === "manual_sync") {
      const { formId, submissions } = body;
      if (!formId) {
        return NextResponse.json({ error: "formId is required for manual sync." }, { status: 400 });
      }

      const { data: form, error: fErr } = await supabase
        .from("registration_forms")
        .select("*")
        .eq("id", formId)
        .single();

      if (fErr || !form) {
        return NextResponse.json({ error: "Form configuration not found." }, { status: 404 });
      }

      const incomingList = Array.isArray(submissions) ? submissions : [];
      if (incomingList.length === 0) {
        // Record manual sync health ping even if 0 new submissions supplied
        const nowIso = new Date().toISOString();
        await supabase
          .from("registration_forms")
          .update({ last_synced_at: nowIso, last_sync_status: "SUCCESS", updated_at: nowIso })
          .eq("id", form.id);

        await supabase.from("sync_logs").insert({
          form_id: form.id,
          event_id: form.event_id,
          sync_type: "MANUAL_SYNC",
          status: "SUCCESS",
          records_received: 0,
          records_inserted: 0,
          records_skipped_duplicate: 0,
          records_failed: 0,
          triggered_by: auth.ctx.username,
        });

        return NextResponse.json({
          success: true,
          message: "Manual sync check completed (0 new submissions provided).",
          inserted: 0,
          skippedDuplicates: 0,
          failed: 0,
        });
      }

      let inserted = 0;
      let skippedDuplicates = 0;
      let failed = 0;
      const results: any[] = [];

      for (const sub of incomingList) {
        const res = await ingestRegistration({
          eventId: form.event_id,
          source: "GOOGLE_FORM",
          sourceFormId: form.id,
          googleResponseId: sub.responseId ? String(sub.responseId).trim() : null,
          submittedAt: sub.submittedAt || null,
          rawFields: sub.answers || sub,
          fieldMapping: (form.field_mapping_json as Record<string, string>) || {},
          defaultPassCategory: form.default_pass_category || undefined,
          defaultAmount: Number(form.default_amount || 0),
        });

        if (res.status === "INSERTED") inserted++;
        else if (res.status === "SKIPPED_DUPLICATE") skippedDuplicates++;
        else failed++;
        results.push(res);
      }

      const syncStatus = failed > 0 && inserted === 0 ? "FAILED" : failed > 0 ? "PARTIAL" : "SUCCESS";
      const nowIso = new Date().toISOString();

      await supabase
        .from("registration_forms")
        .update({
          last_synced_at: nowIso,
          last_sync_status: syncStatus,
          last_sync_error: failed > 0 ? `${failed} row(s) failed.` : null,
          total_synced_count: (form.total_synced_count || 0) + inserted,
          updated_at: nowIso,
        })
        .eq("id", form.id);

      await supabase.from("sync_logs").insert({
        form_id: form.id,
        event_id: form.event_id,
        sync_type: "MANUAL_SYNC",
        status: syncStatus,
        records_received: incomingList.length,
        records_inserted: inserted,
        records_skipped_duplicate: skippedDuplicates,
        records_failed: failed,
        triggered_by: auth.ctx.username,
      });

      await recordAuditLog({
        adminId: auth.ctx.adminId,
        adminUsername: auth.ctx.username,
        adminRole: auth.ctx.role,
        action: "GOOGLE_FORM_MANUAL_SYNC",
        entityType: "registration_form",
        entityId: form.id,
        eventId: form.event_id,
        details: { inserted, skippedDuplicates, failed },
        ipAddress: auth.ctx.ipAddress,
      });

      return NextResponse.json({
        success: true,
        syncStatus,
        inserted,
        skippedDuplicates,
        failed,
        results,
        message: `Manual sync complete: ${inserted} added, ${skippedDuplicates} duplicates skipped, ${failed} failed.`,
      });
    }

    // Create a new Google Form or Google Sheet integration
    const {
      eventId,
      name,
      googleFormId,
      googleFormUrl = "",
      fieldMapping = {},
      defaultPassCategory = "Workshop Pass",
      defaultAmount = 99,
    } = body;

    const extracted =
      extractGoogleSourceId(String(googleFormId || "")) ||
      extractGoogleSourceId(String(googleFormUrl || ""));
    const cleanSourceId = extracted?.id || "";
    const resolvedUrl =
      String(googleFormUrl || "").trim() ||
      (extracted?.kind === "sheet" ? String(googleFormId || "").trim() : "");

    if (!eventId || !name || !cleanSourceId) {
      return NextResponse.json(
        { error: "Event, Label, and Google Sheet/Form URL or ID are required." },
        { status: 400 }
      );
    }

    const webhookSecret = generateWebhookSecret();
    const { data: created, error: createErr } = await supabase
      .from("registration_forms")
      .insert({
        event_id: eventId,
        name: String(name).trim(),
        google_form_id: cleanSourceId,
        google_form_url: resolvedUrl,
        webhook_secret: webhookSecret,
        field_mapping_json: fieldMapping,
        default_pass_category: String(defaultPassCategory || "Workshop Pass").trim(),
        default_amount: Math.max(0, Number(defaultAmount || 0)),
        is_active: true,
      })
      .select("*, events(id, title, slug)")
      .single();

    if (createErr || !created) {
      return NextResponse.json(
        { error: createErr?.message || "Failed to register Google Form." },
        { status: createErr?.code === "23505" ? 409 : 400 }
      );
    }

    await recordAuditLog({
      adminId: auth.ctx.adminId,
      adminUsername: auth.ctx.username,
      adminRole: auth.ctx.role,
      action: "GOOGLE_FORM_CONNECTED",
      entityType: "registration_form",
      entityId: created.id,
      eventId: created.event_id,
      afterState: { name: created.name, google_form_id: created.google_form_id },
      ipAddress: auth.ctx.ipAddress,
    });

    const webhookUrl = resolveWebhookUrl(request);
    const sheetRef = parseGoogleSheetUrl(created.google_form_url || resolvedUrl);
    return NextResponse.json({
      success: true,
      form: {
        ...created,
        webhookUrl,
        appsScript: generateGoogleAppsScriptSnippet({
          webhookUrl,
          googleFormId: created.google_form_id,
          webhookSecret: created.webhook_secret,
        }),
        sheetAppsScript: generateGoogleSheetAppsScriptSnippet({
          webhookUrl,
          spreadsheetId: sheetRef?.spreadsheetId || created.google_form_id,
          sheetGid: sheetRef?.gid || "721793727",
          webhookSecret: created.webhook_secret,
        }),
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const { id, name, googleFormUrl, fieldMapping, defaultPassCategory, defaultAmount, isActive, rotateSecret } = body;
    if (!id) {
      return NextResponse.json({ error: "Form ID is required." }, { status: 400 });
    }

    const supabase = createAdminClient();
    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (name !== undefined) updates.name = String(name).trim();
    if (googleFormUrl !== undefined) updates.google_form_url = String(googleFormUrl).trim();
    if (fieldMapping !== undefined) updates.field_mapping_json = fieldMapping;
    if (defaultPassCategory !== undefined) updates.default_pass_category = String(defaultPassCategory).trim();
    if (defaultAmount !== undefined) updates.default_amount = Math.max(0, Number(defaultAmount || 0));
    if (isActive !== undefined) updates.is_active = Boolean(isActive);
    if (rotateSecret) updates.webhook_secret = generateWebhookSecret();

    const { data: updated, error } = await supabase
      .from("registration_forms")
      .update(updates)
      .eq("id", id)
      .select("*, events(id, title, slug)")
      .single();

    if (error || !updated) {
      return NextResponse.json({ error: error?.message || "Failed to update form." }, { status: 400 });
    }

    await recordAuditLog({
      adminId: auth.ctx.adminId,
      adminUsername: auth.ctx.username,
      adminRole: auth.ctx.role,
      action: rotateSecret ? "GOOGLE_FORM_SECRET_ROTATED" : "GOOGLE_FORM_UPDATED",
      entityType: "registration_form",
      entityId: updated.id,
      eventId: updated.event_id,
      ipAddress: auth.ctx.ipAddress,
    });

    return NextResponse.json({ success: true, form: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Form ID is required." }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { error } = await supabase.from("registration_forms").delete().eq("id", id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await recordAuditLog({
      adminId: auth.ctx.adminId,
      adminUsername: auth.ctx.username,
      adminRole: auth.ctx.role,
      action: "GOOGLE_FORM_DELETED",
      entityType: "registration_form",
      entityId: id,
      ipAddress: auth.ctx.ipAddress,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
