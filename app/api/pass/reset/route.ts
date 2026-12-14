import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { getAdminSession, ADMIN_COOKIE_NAME } from "@/lib/admin/auth";

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
    const session = await getAdminSession(sessionCookie);

    if (!session || session.role !== "organizer") {
      return NextResponse.json(
        { error: "Forbidden. Only event organizers can re-arm or reset passes." },
        { status: 403 }
      );
    }

    let body: any = {};
    try {
      body = await request.json();
    } catch {
      // empty body means reset all
    }

    const { passCode, enrollmentId } = body || {};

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
      } else if (!passCode && !enrollmentId) {
        await supabase.from("entry_logs").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      }
    }

    return NextResponse.json({
      success: true,
      message: passCode
        ? `Pass ${passCode} has been re-armed and reset to NOT_ENTERED.`
        : "All passes re-armed and entry logs cleared.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to reset pass." },
      { status: 500 }
    );
  }
}
