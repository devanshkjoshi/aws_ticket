import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import { recordAuditLog } from "@/lib/admin/audit";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";

export const dynamic = "force-dynamic";

const DEFAULT_SETTINGS = {
  csv_import_limits: { maxFileSizeMb: 10, maxRowsPerImport: 5000, blockDuplicateFileHash: true },
  email_retry_policy: { maxAttempts: 5, baseBackoffSeconds: 60, bulkConcurrency: 3 },
  google_forms_settings: { rateLimitPerMinute: 120, autoAcknowledgeWebhook: true },
};

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ settings: DEFAULT_SETTINGS }, { headers: NO_STORE_HEADERS });
  }

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.from("app_settings").select("*");
    if (error || !data) {
      return NextResponse.json({ settings: DEFAULT_SETTINGS, migrationRequired: Boolean(error) }, { headers: NO_STORE_HEADERS });
    }

    const merged: Record<string, any> = { ...DEFAULT_SETTINGS };
    for (const row of data) {
      merged[row.key] = row.value_json;
    }

    return NextResponse.json({ settings: merged }, { headers: NO_STORE_HEADERS });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const supabase = createAdminClient();

    for (const key of ["csv_import_limits", "email_retry_policy", "google_forms_settings"] as const) {
      if (body[key]) {
        await supabase
          .from("app_settings")
          .upsert(
            {
              key,
              value_json: body[key],
              updated_by: auth.ctx.username,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "key" }
          );
      }
    }

    await recordAuditLog({
      adminId: auth.ctx.adminId,
      adminUsername: auth.ctx.username,
      adminRole: auth.ctx.role,
      action: "APP_SETTINGS_UPDATED",
      entityType: "app_settings",
      details: body,
      ipAddress: auth.ctx.ipAddress,
    });

    return NextResponse.json({ success: true, message: "Platform settings saved." });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
