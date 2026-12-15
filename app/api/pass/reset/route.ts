import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import { recordAuditLog } from "@/lib/admin/audit";

export async function POST(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    let body: any = {};
    try {
      body = await request.json();
    } catch {
      // empty body handled below
    }

    const { passCode, enrollmentId, eventId, confirmResetAll } = body || {};

    if (!passCode && !enrollmentId && !eventId && confirmResetAll !== true) {
      return NextResponse.json(
        { error: "Provide passCode, enrollmentId, eventId, or confirmResetAll: true to reset passes." },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      const supabase = createAdminClient();

      let passQuery = supabase.from("passes").update({
        entry_status: "NOT_ENTERED",
        status: "ACTIVE",
        entered_at: null,
        entry_scanned_by: null,
        updated_at: new Date().toISOString(),
      });

      if (passCode) {
        passQuery = passQuery.eq("pass_code", passCode);
      } else if (enrollmentId) {
        passQuery = passQuery.eq("enrollment_id", enrollmentId);
      } else if (eventId && eventId !== "ALL") {
        passQuery = passQuery.eq("event_id", eventId);
      } else {
        passQuery = passQuery.neq("id", "00000000-0000-0000-0000-000000000000");
      }

      const { data: updatedPasses, error: updateError } = await passQuery.select("id, pass_code, qr_token");

      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 500 });
      }

      // Delete corresponding entry logs
      if (updatedPasses && updatedPasses.length > 0) {
        const passIds = updatedPasses.map((p) => p.id);
        await supabase.from("entry_logs").delete().in("pass_id", passIds);
      } else if (!passCode && !enrollmentId && !eventId) {
        await supabase.from("entry_logs").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      }

      await recordAuditLog({
        adminId: auth.ctx.adminId,
        adminUsername: auth.ctx.username,
        adminRole: auth.ctx.role,
        action: "PASS_ENTRY_RESET",
        entityType: "pass",
        eventId: eventId && eventId !== "ALL" ? eventId : null,
        details: {
          passCode: passCode || null,
          enrollmentId: enrollmentId || null,
          resetCount: updatedPasses?.length || 0,
        },
        ipAddress: auth.ctx.ipAddress,
      });
    }

    return NextResponse.json({
      success: true,
      message: passCode
        ? `Pass ${passCode} has been re-armed and reset to NOT_ENTERED.`
        : "Passes re-armed and entry logs cleared.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to reset pass." },
      { status: 500 }
    );
  }
}
