import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import { recordAuditLog } from "@/lib/admin/audit";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";
import {
  validateCleanupRequest,
  getCleanupPreviewCounts,
  executeDatabaseCleanup,
  type CleanupRequestInput,
} from "@/lib/services/database-cleanup";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ counts: null, error: "Database not configured." }, { status: 500 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get("eventId") || "ALL";
    const counts = await getCleanupPreviewCounts(eventId);
    return NextResponse.json({ counts, eventId }, { headers: NO_STORE_HEADERS });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to fetch cleanup counts." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 500 });
  }

  try {
    const body = (await request.json()) as CleanupRequestInput;
    const validation = validateCleanupRequest(body);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const result = await executeDatabaseCleanup(body);

    await recordAuditLog({
      adminId: auth.ctx.adminId,
      adminUsername: auth.ctx.username,
      adminRole: auth.ctx.role,
      action: body.scope === "full" ? "DATABASE_FULL_CLEANUP" : "DATABASE_EVENT_CLEANUP",
      entityType: body.scope === "full" ? "database" : "event",
      entityId: body.scope === "event" ? body.eventId || null : null,
      eventId: body.scope === "event" && body.mode !== "entire_event" ? body.eventId || null : null,
      details: {
        scope: body.scope,
        mode: body.mode,
        includeAuditLogs: Boolean(body.includeAuditLogs),
        eventTitle: result.eventTitle,
        deleted: result.deleted,
      },
      ipAddress: auth.ctx.ipAddress,
    });

    const msg =
      body.scope === "full"
        ? body.mode === "factory_reset"
          ? "Full database wipe completed. Only admin accounts and system/SMTP settings remain."
          : "All registrations, tickets, payments, and email/scan logs wiped cleanly. Events and forms preserved."
        : body.mode === "entire_event"
          ? `Deleted event "${result.eventTitle || body.eventId}" and all associated records.`
          : `Cleared all registrations, passes, and logs for "${result.eventTitle || body.eventId}".`;

    return NextResponse.json(
      {
        success: true,
        message: msg,
        deleted: result.deleted,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Database cleanup failed." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
