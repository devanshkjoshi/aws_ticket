import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";
import { buildSafeCsv } from "@/lib/security/csv-sanitize";
import { sanitizePostgrestValue } from "@/lib/security/postgrest";
import { recordAuditLog } from "@/lib/admin/audit";
import { recordScanInGoogleSheetAsync } from "@/lib/google-sheets/sync-scan";
import { updateAttendeeName, deleteRegistrations } from "@/lib/services/registration-workflow";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const eventId = searchParams.get("eventId");
  const entryStatus = searchParams.get("entryStatus") || "ALL"; // ALL | ENTERED | NOT_ENTERED
  const search = (searchParams.get("search") || "").trim();
  const format = (searchParams.get("format") || "").toLowerCase();
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const pageSize = Math.min(250, Math.max(10, parseInt(searchParams.get("pageSize") || "100", 10) || 100));

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        summary: {
          totalPasses: 0,
          scannedCount: 0,
          notScannedCount: 0,
          scanRatePercent: 0,
        },
        passes: [],
        recentScans: [],
        total: 0,
        page,
        pageSize,
        totalPages: 1,
        serverTime: new Date().toISOString(),
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  try {
    const supabase = createAdminClient();

    // Fetch summary counts (event-scoped if selected) + recent entry logs + filtered pass rows in parallel
    let baseCountQuery = supabase
      .from("passes")
      .select("id, entry_status, swag_claimed, lunch_claimed, status", { count: "exact" })
      .in("status", ["ACTIVE", "USED"]);

    let passesQuery = supabase
      .from("passes")
      .select(
        `
        id, event_id, event_title, pass_code, attendee_name, enrollment_id,
        pass_type_name, status, entry_status, entered_at, entry_scanned_by,
        swag_claimed, swag_claimed_at, lunch_claimed, lunch_claimed_at,
        created_at, last_generated_at,
        bookings(id, registration_code, full_name, email, mobile_number, department, year_semester, pass_category, food_option, custom_answers_json),
        events(id, title, event_date)
        `,
        { count: "exact" }
      )
      .in("status", ["ACTIVE", "USED"]);

    let logsQuery = supabase
      .from("entry_logs")
      .select("id, pass_id, qr_token_scanned, scan_result, scan_type, scanner_note, scanned_at, event_id")
      .order("scanned_at", { ascending: false })
      .limit(25);

    if (eventId && eventId !== "ALL") {
      baseCountQuery = baseCountQuery.eq("event_id", eventId);
      passesQuery = passesQuery.eq("event_id", eventId);
      logsQuery = logsQuery.eq("event_id", eventId);
    }

    if (entryStatus === "ENTERED") {
      passesQuery = passesQuery.eq("entry_status", "ENTERED").order("entered_at", { ascending: false, nullsFirst: false });
    } else if (entryStatus === "NOT_ENTERED") {
      passesQuery = passesQuery.neq("entry_status", "ENTERED").order("created_at", { ascending: false });
    } else {
      passesQuery = passesQuery
        .order("entry_status", { ascending: true }) // ENTERED sorts before NOT_ENTERED alphabetically
        .order("entered_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false });
    }

    if (search) {
      const safe = sanitizePostgrestValue(search);
      if (safe) {
        const { data: matchedBookings } = await supabase
          .from("bookings")
          .select("id")
          .or(
            `full_name.ilike.%${safe}%,email.ilike.%${safe}%,mobile_number.ilike.%${safe}%,registration_code.ilike.%${safe}%,enrollment_id.ilike.%${safe}%`
          )
          .limit(200);

        const matchedIds = (matchedBookings || []).map((b: any) => b.id).filter(Boolean);
        const baseOr = `attendee_name.ilike.%${safe}%,pass_code.ilike.%${safe}%,enrollment_id.ilike.%${safe}%`;
        passesQuery = passesQuery.or(
          matchedIds.length > 0 ? `${baseOr},booking_id.in.(${matchedIds.join(",")})` : baseOr
        );
      }
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const [
      { data: allPassStatuses, error: summaryErr },
      { data: passRows, count, error: passesErr },
      { data: logRows },
    ] = await Promise.all([
      baseCountQuery,
      format === "csv" ? passesQuery.limit(2000) : passesQuery.range(from, to),
      logsQuery,
    ]);

    if (summaryErr || passesErr) {
      return NextResponse.json(
        { error: summaryErr?.message || passesErr?.message || "Failed to load entry data." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const allList = allPassStatuses || [];
    const scannedCount = allList.filter((p: any) => p.entry_status === "ENTERED").length;
    const swagClaimedCount = allList.filter((p: any) => Boolean(p.swag_claimed)).length;
    const lunchClaimedCount = allList.filter((p: any) => Boolean(p.lunch_claimed)).length;
    const totalPasses = allList.length;
    const notScannedCount = Math.max(0, totalPasses - scannedCount);
    const scanRatePercent = totalPasses > 0 ? Math.round((scannedCount / totalPasses) * 100) : 0;

    if (format === "csv") {
      const csvText = buildSafeCsv(
        [
          "Pass Code",
          "Entry Status",
          "Entered At (IST)",
          "Swag / Kit",
          "Lunch / Meal",
          "Attendee Name",
          "Enrollment / Reg ID",
          "Email",
          "Mobile",
          "Event",
          "Pass Category",
        ],
        (passRows || []).map((p: any) => {
          const booking = Array.isArray(p.bookings) ? p.bookings[0] : p.bookings;
          const event = Array.isArray(p.events) ? p.events[0] : p.events;
          const isEntered = p.entry_status === "ENTERED";
          return [
            p.pass_code || "",
            isEntered ? "SCANNED (ENTERED)" : "NOT SCANNED",
            p.entered_at
              ? new Date(p.entered_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
              : "",
            p.swag_claimed ? "CLAIMED" : "PENDING",
            p.lunch_claimed ? "CLAIMED" : "PENDING",
            p.attendee_name || booking?.full_name || "",
            booking?.registration_code || p.enrollment_id || "",
            booking?.email || "",
            booking?.mobile_number || "",
            event?.title || p.event_title || "",
            p.pass_type_name || booking?.pass_category || "",
          ];
        })
      );

      return new NextResponse(csvText, {
        headers: {
          ...NO_STORE_HEADERS,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="entry-status-report-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    // Map pass metadata into recent logs for rich live feed display
    const passById = new Map<string, any>();
    for (const p of passRows || []) {
      passById.set(p.id, p);
    }

    const missingLogPassIds = Array.from(
      new Set(
        (logRows || [])
          .map((l: any) => l.pass_id)
          .filter((id: string | null) => id && !passById.has(id))
      )
    ) as string[];

    if (missingLogPassIds.length > 0) {
      const { data: extraPasses } = await supabase
        .from("passes")
        .select("id, pass_code, attendee_name, pass_type_name, event_title")
        .in("id", missingLogPassIds);
      for (const ep of extraPasses || []) {
        passById.set(ep.id, ep);
      }
    }

    const recentScans = (logRows || []).map((log: any) => {
      const linkedPass = log.pass_id ? passById.get(log.pass_id) : null;
      return {
        id: log.id,
        scanResult: log.scan_result,
        scanType: log.scan_type || "ENTRY",
        scannerNote: log.scanner_note,
        scannedAt: log.scanned_at,
        passCode: linkedPass?.pass_code || null,
        attendeeName: linkedPass?.attendee_name || null,
        passTypeName: linkedPass?.pass_type_name || null,
        eventTitle: linkedPass?.event_title || null,
      };
    });

    const totalCount = count || 0;

    return NextResponse.json(
      {
        summary: {
          totalPasses,
          scannedCount,
          notScannedCount,
          scanRatePercent,
          swagClaimedCount,
          lunchClaimedCount,
        },
        passes: passRows || [],
        recentScans,
        total: totalCount,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
        serverTime: new Date().toISOString(),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load live entry data." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase not configured." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body = await request.json();
    const passId = typeof body?.passId === "string" ? body.passId.trim() : "";
    const allowedActions = new Set([
      "mark_entered",
      "undo_entry",
      "mark_swag",
      "undo_swag",
      "mark_lunch",
      "undo_lunch",
      "update_name",
      "delete_attendee",
    ]);
    const action = allowedActions.has(body?.action) ? String(body.action) : "mark_entered";

    if (!passId) {
      return NextResponse.json(
        { error: "Pass ID is required." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (action === "delete_attendee") {
      const delRes = await deleteRegistrations({
        passId,
        admin: {
          adminId: auth.ctx.adminId,
          username: auth.ctx.username,
          role: auth.ctx.role,
          ipAddress: auth.ctx.ipAddress,
        },
      });
      return NextResponse.json(delRes, {
        status: delRes.success ? 200 : 400,
        headers: NO_STORE_HEADERS,
      });
    }

    if (action === "update_name") {
      const nextName = String(body?.attendeeName ?? body?.fullName ?? "");
      const upd = await updateAttendeeName({
        passId,
        fullName: nextName,
        admin: {
          adminId: auth.ctx.adminId,
          username: auth.ctx.username,
          role: auth.ctx.role,
          ipAddress: auth.ctx.ipAddress,
        },
      });
      if (!upd.success) {
        return NextResponse.json(
          { error: upd.error || "Failed to update attendee name." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(
        {
          success: true,
          action,
          fullName: upd.fullName,
          message: `Attendee name updated to "${upd.fullName}".`,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const supabase = createAdminClient();
    const { data: pass, error: fetchErr } = await supabase
      .from("passes")
      .select(
        "*, bookings(id, full_name, email, mobile_number, department, enrollment_id, food_option)"
      )
      .eq("id", passId)
      .maybeSingle();

    if (fetchErr || !pass) {
      return NextResponse.json(
        { error: "Pass not found." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const nowIso = new Date().toISOString();

    if (
      action === "mark_swag" ||
      action === "undo_swag" ||
      action === "mark_lunch" ||
      action === "undo_lunch"
    ) {
      const isSwag = action.endsWith("swag");
      const markTrue = action.startsWith("mark_");
      const claimCol = isSwag ? "swag_claimed" : "lunch_claimed";
      const timeCol = isSwag ? "swag_claimed_at" : "lunch_claimed_at";
      const scanType = isSwag ? "SWAG" : "LUNCH";
      const label = isSwag ? "Swag / Kit" : "Lunch / Meal";

      const { data: updatedPass, error: updateErr } = await supabase
        .from("passes")
        .update({
          [claimCol]: markTrue,
          [timeCol]: markTrue ? nowIso : null,
          updated_at: nowIso,
        })
        .eq("id", pass.id)
        .select("*")
        .single();

      if (updateErr) {
        return NextResponse.json(
          { error: updateErr.message || `Failed to update ${label} status.` },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }

      if (markTrue) {
        try {
          await supabase.from("entry_logs").insert({
            pass_id: pass.id,
            qr_token_scanned: pass.qr_token || pass.pass_code,
            scan_result: "SUCCESS",
            scan_type: scanType,
            scanner_note: `Direct ${label} issued by ${auth.ctx.username}`,
            event_id: pass.event_id || null,
          });
        } catch {}
      }

      await recordAuditLog({
        adminId: auth.ctx.adminId,
        adminUsername: auth.ctx.username,
        adminRole: auth.ctx.role,
        action: markTrue ? `MANUAL_${scanType}_CLAIMED` : `MANUAL_${scanType}_RESET`,
        entityType: "pass",
        entityId: pass.id,
        eventId: pass.event_id,
        beforeState: { [claimCol]: Boolean((pass as any)[claimCol]) },
        afterState: { [claimCol]: markTrue },
        details: { pass_code: pass.pass_code, attendee_name: pass.attendee_name },
      });

      return NextResponse.json(
        {
          success: true,
          action,
          pass: updatedPass,
          message: markTrue
            ? `${label} marked claimed for ${pass.attendee_name} (${pass.pass_code}).`
            : `${label} claim reset for ${pass.pass_code}.`,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (action === "undo_entry") {
      const { data: updatedPass, error: updateErr } = await supabase
        .from("passes")
        .update({
          entry_status: "NOT_ENTERED",
          status: "ACTIVE",
          entered_at: null,
          entry_scanned_by: null,
          updated_at: nowIso,
        })
        .eq("id", pass.id)
        .select("*")
        .single();

      if (updateErr) {
        return NextResponse.json(
          { error: updateErr.message || "Failed to reset entry status." },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }

      await recordAuditLog({
        adminId: auth.ctx.adminId,
        adminUsername: auth.ctx.username,
        adminRole: auth.ctx.role,
        action: "MANUAL_ENTRY_RESET",
        entityType: "pass",
        entityId: pass.id,
        eventId: pass.event_id,
        beforeState: { entry_status: pass.entry_status, entered_at: pass.entered_at },
        afterState: { entry_status: "NOT_ENTERED", entered_at: null },
        details: { pass_code: pass.pass_code, attendee_name: pass.attendee_name },
      });

      return NextResponse.json(
        { success: true, action, pass: updatedPass, message: `Reset entry status for ${pass.pass_code}.` },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (pass.entry_status === "ENTERED") {
      return NextResponse.json(
        { success: true, alreadyEntered: true, action, pass, message: `${pass.pass_code} is already checked in.` },
        { headers: NO_STORE_HEADERS }
      );
    }

    const { data: updatedPass, error: updateErr } = await supabase
      .from("passes")
      .update({
        entry_status: "ENTERED",
        status: "USED",
        entered_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", pass.id)
      .select("*")
      .single();

    if (updateErr) {
      return NextResponse.json(
        { error: updateErr.message || "Failed to mark direct entry." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    try {
      await supabase.from("entry_logs").insert({
        pass_id: pass.id,
        qr_token_scanned: pass.qr_token || pass.pass_code,
        scan_result: "SUCCESS",
        scanner_note: `Direct Entry by ${auth.ctx.username}`,
        event_id: pass.event_id || null,
      });
    } catch {
      // Optional log failure should not break direct check-in
    }

    const booking = Array.isArray((pass as any).bookings)
      ? (pass as any).bookings[0]
      : (pass as any).bookings;

    recordScanInGoogleSheetAsync({
      attendeeName: pass.attendee_name || booking?.full_name || "Attendee",
      enrollmentId: pass.enrollment_id || booking?.enrollment_id || pass.pass_code,
      department: booking?.department || "-",
      mobileNumber: booking?.mobile_number || "-",
      foodOption: booking?.food_option || "Regular",
      passCode: pass.pass_code,
      passType: pass.pass_type_name || "Builder Pass",
      scannedBy: `Direct Entry (${auth.ctx.username})`,
    });

    await recordAuditLog({
      adminId: auth.ctx.adminId,
      adminUsername: auth.ctx.username,
      adminRole: auth.ctx.role,
      action: "MANUAL_DIRECT_ENTRY",
      entityType: "pass",
      entityId: pass.id,
      eventId: pass.event_id,
      beforeState: { entry_status: pass.entry_status },
      afterState: { entry_status: "ENTERED", entered_at: nowIso },
      details: { pass_code: pass.pass_code, attendee_name: pass.attendee_name },
    });

    return NextResponse.json(
      { success: true, action, pass: updatedPass, message: `Direct entry marked for ${pass.attendee_name} (${pass.pass_code}).` },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to process direct entry." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
