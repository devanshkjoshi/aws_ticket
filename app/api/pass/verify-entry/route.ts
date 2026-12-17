import { NextResponse, after } from "next/server";
import { cookies } from "next/headers";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { getAdminSession, ADMIN_COOKIE_NAME } from "@/lib/admin/auth";
import { requireAdminContext } from "@/lib/admin/session";
import { recordAuditLog } from "@/lib/admin/audit";
import { sanitizePostgrestValue } from "@/lib/security/postgrest";
import { recordScanInGoogleSheet, recordScanInGoogleSheetAsync } from "@/lib/google-sheets/sync-scan";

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

/**
 * Dispatches scan data to Google Sheets with enriched attendee details.
 */
async function dispatchGoogleSheetSync(
  supabase: any,
  passCode: string,
  defaults: {
    attendeeName: string;
    enrollmentId: string;
    passType?: string;
    scannedBy?: string;
  }
) {
  const webhookUrl = process.env.GOOGLE_SHEET_SCAN_WEBHOOK_URL?.trim();
  if (!webhookUrl || !webhookUrl.startsWith("http")) return;

  try {
    const { data: pass } = await supabase
      .from("passes")
      .select(
        "pass_code, attendee_name, enrollment_id, pass_type_name, bookings(department, mobile_number, food_option)"
      )
      .eq("pass_code", passCode)
      .maybeSingle();

    const booking = Array.isArray(pass?.bookings)
      ? pass?.bookings[0]
      : pass?.bookings;

    await recordScanInGoogleSheet({
      attendeeName: pass?.attendee_name || defaults.attendeeName,
      enrollmentId: pass?.enrollment_id || defaults.enrollmentId,
      department: booking?.department || "-",
      mobileNumber: booking?.mobile_number || "-",
      foodOption: booking?.food_option || "Regular",
      passCode: passCode,
      passType: pass?.pass_type_name || defaults.passType || "Regular Pass",
      scannedBy: defaults.scannedBy || "Gate Scanner",
    });
  } catch {
    await recordScanInGoogleSheet({
      attendeeName: defaults.attendeeName,
      enrollmentId: defaults.enrollmentId,
      department: "-",
      mobileNumber: "-",
      foodOption: "Regular",
      passCode: passCode,
      passType: defaults.passType || "Regular Pass",
      scannedBy: defaults.scannedBy || "Gate Scanner",
    }).catch(() => {});
  }
}

/**
 * Extracts the canonical pass identifier from raw scan input
 * (handles full URLs like /verify/TCP26-XXX or /pass/TCP26-XXX, query params, or raw codes).
 */
function extractPassIdentifier(input: string): string {
  if (!input || typeof input !== "string") return "";
  let clean = input.trim();

  // 1. If full URL (e.g. https://tempdemodevansh.vercel.app/verify/AWS26-6SVQ6L or with query params)
  try {
    if (clean.startsWith("http://") || clean.startsWith("https://")) {
      const url = new URL(clean);
      if (url.searchParams.get("token")) {
        return url.searchParams.get("token")!.trim();
      }
      const pathParts = url.pathname.split("/").filter(Boolean);
      const verifyIdx = pathParts.indexOf("verify");
      if (verifyIdx !== -1 && pathParts[verifyIdx + 1]) {
        return decodeURIComponent(pathParts[verifyIdx + 1]).trim();
      }
      const passIdx = pathParts.indexOf("pass");
      if (passIdx !== -1 && pathParts[passIdx + 1]) {
        return decodeURIComponent(pathParts[passIdx + 1]).trim();
      }
    }
  } catch {}

  // 2. Fallback string patterns
  if (clean.includes("token=")) {
    clean = clean.split("token=")[1].split("&")[0];
  } else if (clean.includes("/verify/")) {
    clean = clean.split("/verify/")[1].split("/")[0].split("?")[0];
  } else if (clean.includes("/pass/")) {
    clean = clean.split("/pass/")[1].split("/")[0].split("?")[0];
  }

  // 3. Remove query parameters, hashes, trailing slashes
  clean = clean.split("?")[0].split("#")[0].replace(/\/+$/, "").trim();

  return clean;
}

type ScanMode = "ENTRY" | "SWAG" | "LUNCH" | "COMBO";

function extractCounterDetail(booking: any, scanMode: ScanMode): string | null {
  if (!booking) return null;
  if (scanMode === "ENTRY") return null;
  const answers =
    booking.custom_answers_json && typeof booking.custom_answers_json === "object"
      ? booking.custom_answers_json
      : {};

  let kitDetail: string | null = null;
  let foodDetail: string | null = null;

  if (scanMode === "SWAG" || scanMode === "COMBO") {
    for (const [k, v] of Object.entries(answers)) {
      if (/shirt|t-?shirt|tee|size|swag|kit/i.test(k) && String(v || "").trim()) {
        kitDetail = `Kit/Size: ${String(v).trim()}`;
        break;
      }
    }
    if (scanMode === "SWAG") return kitDetail;
  }

  for (const [k, v] of Object.entries(answers)) {
    if (/food|lunch|meal|diet/i.test(k) && String(v || "").trim()) {
      foodDetail = `Meal: ${String(v).trim()}`;
      break;
    }
  }
  if (!foodDetail && booking.food_option && booking.food_option !== "Not Included") {
    foodDetail = `Meal: ${booking.food_option}`;
  }

  if (scanMode === "COMBO") {
    return [kitDetail, foodDetail].filter(Boolean).join(" · ") || null;
  }
  return foodDetail;
}

export async function POST(request: Request) {
  let sessionCookie: string | undefined;
  try {
    const cookieStore = await cookies();
    sessionCookie = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  } catch {
    const rawCookieHeader = request.headers.get("cookie") || "";
    const match = rawCookieHeader
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${ADMIN_COOKIE_NAME}=`));
    sessionCookie = match ? decodeURIComponent(match.slice(ADMIN_COOKIE_NAME.length + 1)) : undefined;
  }

  const session = await getAdminSession(sessionCookie);
  if (!session) {
    return NextResponse.json(
      { status: "INVALID", message: "Unauthorized. Gate scanner or organizer login required." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const { qrToken, scannedBy, eventId, action, passId, counter, value, counters } = body;
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const safeScannedByUuid =
      scannedBy && typeof scannedBy === "string" && uuidRe.test(scannedBy.trim())
        ? scannedBy.trim()
        : session.adminId && uuidRe.test(session.adminId)
          ? session.adminId
          : null;
    const scannerLabel =
      session.username || (scannedBy && typeof scannedBy === "string" ? scannedBy : "Gate Scanner");

    // 1-Click live toggle for Entry, Goodies (Swag), or Food (Lunch) directly from the Scan Result Card
    if (action === "toggle_counter" && passId && counter) {
      if (!isSupabaseConfigured()) {
        return NextResponse.json({
          success: true,
          entry_claimed: counter === "entry" ? Boolean(value) : undefined,
          swag_claimed: counter === "swag" ? Boolean(value) : undefined,
          lunch_claimed: counter === "lunch" ? Boolean(value) : undefined,
        });
      }

      const supabase = createAdminClient();
      const nowIso = new Date().toISOString();
      const targetVal = Boolean(value);
      const updatePayload: Record<string, any> = { updated_at: nowIso };
      let logType = "ENTRY";
      let note = "";

      if (counter === "entry") {
        updatePayload.entry_status = targetVal ? "ENTERED" : "NOT_ENTERED";
        updatePayload.status = targetVal ? "USED" : "ACTIVE";
        updatePayload.entered_at = targetVal ? nowIso : null;
        updatePayload.entry_scanned_by = targetVal ? safeScannedByUuid : null;
        logType = "ENTRY";
        note = targetVal
          ? `Marked Entry at Scanner Desk (${scannerLabel})`
          : `Entry Unchecked at Scanner Desk (${scannerLabel})`;
      } else if (counter === "swag") {
        updatePayload.swag_claimed = targetVal;
        updatePayload.swag_claimed_at = targetVal ? nowIso : null;
        logType = "SWAG";
        note = targetVal ? "Goodies / Kit Issued at Scanner Desk" : "Goodies Unchecked at Scanner Desk";
      } else if (counter === "lunch") {
        updatePayload.lunch_claimed = targetVal;
        updatePayload.lunch_claimed_at = targetVal ? nowIso : null;
        logType = "LUNCH";
        note = targetVal ? "Food Coupon Issued at Scanner Desk" : "Food Unchecked at Scanner Desk";
      } else {
        return NextResponse.json({ error: "Invalid counter type." }, { status: 400 });
      }

      let toggleQuery = supabase
        .from("passes")
        .update(updatePayload)
        .eq("id", passId);

      if (eventId && eventId !== "ALL") {
        toggleQuery = toggleQuery.eq("event_id", eventId);
      }

      const { data: updatedPass, error: updErr } = await toggleQuery
        .select("id, event_id, qr_token, entry_status, swag_claimed, lunch_claimed")
        .single();

      if (updErr || !updatedPass) {
        return NextResponse.json({ error: updErr?.message || "Failed to update pass." }, { status: 400 });
      }

      scheduleBackground(async () => {
        try {
          await supabase.from("entry_logs").insert({
            pass_id: updatedPass.id,
            event_id: updatedPass.event_id,
            qr_token_scanned: updatedPass.qr_token,
            scan_result: targetVal ? "SUCCESS" : "UNDO",
            scan_type: logType,
            scanned_by: safeScannedByUuid,
            scanner_note: note,
          });
        } catch {}
      });

      return NextResponse.json({
        success: true,
        pass_id: updatedPass.id,
        entry_claimed: updatedPass.entry_status === "ENTERED",
        swag_claimed: Boolean(updatedPass.swag_claimed),
        lunch_claimed: Boolean(updatedPass.lunch_claimed),
      });
    }

    const rawMode = String(body?.scanMode || "ENTRY").toUpperCase();
    const scanMode: ScanMode =
      rawMode === "SWAG" || rawMode === "LUNCH" || rawMode === "COMBO" ? rawMode : "ENTRY";

    if (!qrToken || typeof qrToken !== "string") {
      return NextResponse.json(
        { status: "INVALID", message: "QR token is required." },
        { status: 400 }
      );
    }

    const cleanToken = qrToken.trim();
    const parsedIdentifier = extractPassIdentifier(cleanToken);

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { status: "INVALID", message: "Database is not configured." },
        { status: 503 }
      );
    }

    if (!eventId || eventId === "ALL") {
      return NextResponse.json(
        {
          status: "INVALID",
          message: "Select a specific Gate Event before scanning. Passes must match the active event.",
        },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const isHexQrToken = /^[0-9a-f]{64}$/i.test(parsedIdentifier);

    // Fast path for Gate Entry: 1 single atomic DB round-trip when a canonical 64-char QR token is scanned
    if (scanMode === "ENTRY" && isHexQrToken) {
      const { data: fastRpc, error: fastRpcErr } = await supabase.rpc(
        "verify_and_mark_entry" as any,
        {
        p_qr_token: parsedIdentifier,
        p_scanned_by: safeScannedByUuid,
        p_event_id: eventId || null,
        }
      );

      if (
        !fastRpcErr &&
        fastRpc &&
        !(fastRpc.status === "INVALID" && fastRpc.message?.includes("Invalid QR"))
      ) {
        if (fastRpc.status === "SUCCESS") {
          scheduleBackground(() =>
            dispatchGoogleSheetSync(supabase, fastRpc.pass_code || parsedIdentifier, {
              attendeeName: fastRpc.attendee_name,
              enrollmentId: fastRpc.enrollment_id,
              passType: fastRpc.pass_type,
              scannedBy: scannedBy || "Gate Scanner",
            })
          );
        }
        return NextResponse.json({ ...fastRpc, scan_mode: "ENTRY" });
      }
    }

    // Fallback lookup (or Counter lookup for SWAG / LUNCH): match by qr_token, pass_code, or pass UUID
    const safeIdentifier = sanitizePostgrestValue(parsedIdentifier);
    const safeCleanToken = sanitizePostgrestValue(cleanToken);
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(safeIdentifier);
    const upperCode = safeIdentifier.toUpperCase();
    const lowerCode = safeIdentifier.toLowerCase();

    let passQuery = supabase
      .from("passes")
      .select("*, bookings(food_option, custom_answers_json)");
    if (isUuid) {
      passQuery = passQuery.or(
        `qr_token.eq.${safeIdentifier},qr_token.eq.${safeCleanToken},pass_code.eq.${upperCode},id.eq.${safeIdentifier}`
      );
    } else if (isHexQrToken) {
      passQuery = passQuery.or(
        `qr_token.eq.${upperCode},qr_token.eq.${lowerCode},qr_token.eq.${safeIdentifier}`
      );
    } else if (safeIdentifier) {
      passQuery = passQuery.or(
        `qr_token.eq.${safeIdentifier},qr_token.eq.${safeCleanToken || safeIdentifier},pass_code.eq.${upperCode}`
      );
    } else {
      return NextResponse.json({
        status: "INVALID",
        scan_mode: scanMode,
        message: "This pass could not be verified. Invalid QR code.",
      });
    }

    const { data: pass, error: passError } = await passQuery.maybeSingle();

    if (passError || !pass) {
      if (!isHexQrToken || scanMode !== "ENTRY") {
        scheduleBackground(async () => {
          try {
            await supabase.from("entry_logs").insert({
              qr_token_scanned: cleanToken,
              scan_result: "INVALID",
              scan_type: scanMode,
              scanned_by: safeScannedByUuid,
              scanner_note: `Token not found (${scannerLabel})`,
            });
          } catch {}
        });
      }

      return NextResponse.json({
        status: "INVALID",
        scan_mode: scanMode,
        message: "This pass could not be verified. Invalid QR code.",
      });
    }

    // Handle All-In-One Combo Mode (Entry + Goodies + Food in ONE scan)
    if (scanMode === "COMBO") {
      if (eventId && (!pass.event_id || pass.event_id !== eventId)) {
        return NextResponse.json({
          status: "INVALID",
          scan_mode: "COMBO",
          message: `Wrong event! This pass belongs to "${pass.event_title || "another event"}", not the selected gate event.`,
          attendee_name: pass.attendee_name,
          enrollment_id: pass.enrollment_id,
          pass_code: pass.pass_code,
          pass_type: pass.pass_type_name,
        });
      }

      if (pass.status !== "ACTIVE" && pass.status !== "USED") {
        return NextResponse.json({
          status: "INVALID",
          scan_mode: "COMBO",
          message: `Pass is no longer active (Status: ${pass.status}).`,
        });
      }

      const booking = Array.isArray((pass as any).bookings)
        ? (pass as any).bookings[0]
        : (pass as any).bookings;
      const counterDetail = extractCounterDetail(booking, "COMBO");

      const wantEntry = counters?.entry !== false;
      const wantSwag = Boolean(counters?.swag ?? false);
      const wantLunch = Boolean(counters?.lunch ?? false);

      const alreadyEntry = pass.entry_status === "ENTERED";
      const alreadySwag = Boolean((pass as any).swag_claimed);
      const alreadyLunch = Boolean((pass as any).lunch_claimed);

      const swagDetail = extractCounterDetail(booking, "SWAG");
      const foodDetail = extractCounterDetail(booking, "LUNCH");

      const nowIso = new Date().toISOString();
      const updatePayload: Record<string, any> = { updated_at: nowIso };
      const markedNow: string[] = [];

      if (wantEntry && !alreadyEntry) {
        updatePayload.entry_status = "ENTERED";
        updatePayload.status = "USED";
        updatePayload.entered_at = nowIso;
        updatePayload.entry_scanned_by = safeScannedByUuid;
        markedNow.push("Entry");
      }
      if (wantSwag && !alreadySwag) {
        updatePayload.swag_claimed = true;
        updatePayload.swag_claimed_at = nowIso;
        markedNow.push("Goodies");
      }
      if (wantLunch && !alreadyLunch) {
        updatePayload.lunch_claimed = true;
        updatePayload.lunch_claimed_at = nowIso;
        markedNow.push("Food");
      }

      if (markedNow.length === 0) {
        scheduleBackground(async () => {
          try {
            await supabase.from("entry_logs").insert({
              pass_id: pass.id,
              qr_token_scanned: cleanToken,
              scan_result: "ALREADY_USED",
              scan_type: "COMBO",
              event_id: pass.event_id || null,
              scanned_by: safeScannedByUuid,
              scanner_note: `Duplicate entry / counters already marked (${scannerLabel})`,
            });
          } catch {}
        });

        return NextResponse.json({
          status: "ALREADY_USED",
          scan_mode: "COMBO",
          pass_id: pass.id,
          counter_detail: counterDetail,
          swag_detail: swagDetail,
          food_detail: foodDetail,
          marked_now: [],
          entry_claimed: alreadyEntry,
          swag_claimed: alreadySwag,
          lunch_claimed: alreadyLunch,
          message: "Entry was already marked for this pass. Check Goodies & Food status below.",
          attendee_name: pass.attendee_name,
          enrollment_id: pass.enrollment_id,
          pass_code: pass.pass_code,
          pass_type: pass.pass_type_name,
          entered_at: pass.entered_at || (pass as any).swag_claimed_at || (pass as any).lunch_claimed_at,
        });
      }

      let atomicComboUpdate = supabase
        .from("passes")
        .update(updatePayload)
        .eq("id", pass.id);

      if (wantEntry && !alreadyEntry) {
        atomicComboUpdate = atomicComboUpdate.eq("entry_status", "NOT_ENTERED");
      }
      if (wantSwag && !alreadySwag) {
        atomicComboUpdate = atomicComboUpdate.neq("swag_claimed", true);
      }
      if (wantLunch && !alreadyLunch) {
        atomicComboUpdate = atomicComboUpdate.neq("lunch_claimed", true);
      }

      const { data: updatedRow, error: updErr } = await atomicComboUpdate
        .select("id, entry_status, swag_claimed, lunch_claimed, entered_at")
        .maybeSingle();

      if (updErr) {
        return NextResponse.json({
          status: "INVALID",
          scan_mode: "COMBO",
          message: updErr.message || "Failed to update entry & counters.",
        });
      }

      if (!updatedRow) {
        const { data: latestPass } = await supabase
          .from("passes")
          .select("id, entry_status, swag_claimed, lunch_claimed, entered_at, swag_claimed_at, lunch_claimed_at")
          .eq("id", pass.id)
          .maybeSingle();

        return NextResponse.json({
          status: "ALREADY_USED",
          scan_mode: "COMBO",
          pass_id: pass.id,
          counter_detail: counterDetail,
          swag_detail: swagDetail,
          food_detail: foodDetail,
          marked_now: [],
          entry_claimed: latestPass ? latestPass.entry_status === "ENTERED" : alreadyEntry,
          swag_claimed: latestPass ? Boolean(latestPass.swag_claimed) : alreadySwag,
          lunch_claimed: latestPass ? Boolean(latestPass.lunch_claimed) : alreadyLunch,
          message: "Pass was already updated by another scanner. Check current status below.",
          attendee_name: pass.attendee_name,
          enrollment_id: pass.enrollment_id,
          pass_code: pass.pass_code,
          pass_type: pass.pass_type_name,
          entered_at: latestPass?.entered_at || pass.entered_at || nowIso,
        });
      }

      scheduleBackground(async () => {
        try {
          await supabase.from("entry_logs").insert({
            pass_id: pass.id,
            qr_token_scanned: cleanToken,
            scan_result: "SUCCESS",
            scan_type: "COMBO",
            event_id: pass.event_id || null,
            scanned_by: safeScannedByUuid,
            scanner_note: `Marked: ${markedNow.join(", ")}${counterDetail ? ` (${counterDetail})` : ""} · by ${scannerLabel}`,
          });
        } catch {}
        if (markedNow.includes("Entry")) {
          await dispatchGoogleSheetSync(supabase, pass.pass_code, {
            attendeeName: pass.attendee_name,
            enrollmentId: pass.enrollment_id,
            passType: pass.pass_type_name,
            scannedBy: scannerLabel,
          });
        }
      });

      return NextResponse.json({
        status: "SUCCESS",
        scan_mode: "COMBO",
        pass_id: pass.id,
        counter_detail: counterDetail,
        swag_detail: swagDetail,
        food_detail: foodDetail,
        marked_now: markedNow,
        entry_claimed: updatedRow.entry_status === "ENTERED",
        swag_claimed: Boolean(updatedRow.swag_claimed),
        lunch_claimed: Boolean(updatedRow.lunch_claimed),
        message: `Marked: ${markedNow.join(" + ")}!`,
        attendee_name: pass.attendee_name,
        enrollment_id: pass.enrollment_id,
        pass_code: pass.pass_code,
        pass_type: pass.pass_type_name,
        entered_at: updatedRow.entered_at || nowIso,
      });
    }

    // Handle Swag / T-Shirt or Lunch Counter scans with atomic double-claim protection
    if (scanMode === "SWAG" || scanMode === "LUNCH") {
      if (eventId && (!pass.event_id || pass.event_id !== eventId)) {
        return NextResponse.json({
          status: "INVALID",
          scan_mode: scanMode,
          message: `Wrong event! This pass belongs to "${pass.event_title || "another event"}", not the selected gate event.`,
          attendee_name: pass.attendee_name,
          enrollment_id: pass.enrollment_id,
          pass_code: pass.pass_code,
          pass_type: pass.pass_type_name,
        });
      }

      if (pass.status !== "ACTIVE" && pass.status !== "USED") {
        return NextResponse.json({
          status: "INVALID",
          scan_mode: scanMode,
          message: `Pass is no longer active (Status: ${pass.status}).`,
        });
      }

      const booking = Array.isArray((pass as any).bookings)
        ? (pass as any).bookings[0]
        : (pass as any).bookings;
      const counterDetail = extractCounterDetail(booking, scanMode);
      const isSwag = scanMode === "SWAG";
      const claimCol = isSwag ? "swag_claimed" : "lunch_claimed";
      const timeCol = isSwag ? "swag_claimed_at" : "lunch_claimed_at";
      const counterTitle = isSwag ? "Swag / Kit" : "Lunch / Meal";

      if ((pass as any)[claimCol]) {
        scheduleBackground(async () => {
          try {
            await supabase.from("entry_logs").insert({
              pass_id: pass.id,
              qr_token_scanned: cleanToken,
              scan_result: "ALREADY_USED",
              scan_type: scanMode,
              event_id: pass.event_id || null,
              scanned_by: safeScannedByUuid,
              scanner_note: `Duplicate ${counterTitle} claim attempt (${scannerLabel})`,
            });
          } catch {}
        });

        return NextResponse.json({
          status: "ALREADY_USED",
          scan_mode: scanMode,
          counter_detail: counterDetail,
          message: `${counterTitle} has already been claimed for this pass!`,
          attendee_name: pass.attendee_name,
          enrollment_id: pass.enrollment_id,
          pass_code: pass.pass_code,
          pass_type: pass.pass_type_name,
          entered_at: (pass as any)[timeCol] || pass.updated_at,
        });
      }

      const nowIso = new Date().toISOString();
      const { data: claimedRow, error: claimErr } = await supabase
        .from("passes")
        .update({
          [claimCol]: true,
          [timeCol]: nowIso,
          updated_at: nowIso,
        })
        .eq("id", pass.id)
        .neq(claimCol, true)
        .select("id")
        .maybeSingle();

      if (claimErr || !claimedRow) {
        return NextResponse.json({
          status: "ALREADY_USED",
          scan_mode: scanMode,
          counter_detail: counterDetail,
          message: `${counterTitle} has already been claimed for this pass!`,
          attendee_name: pass.attendee_name,
          enrollment_id: pass.enrollment_id,
          pass_code: pass.pass_code,
          pass_type: pass.pass_type_name,
          entered_at: (pass as any)[timeCol] || nowIso,
        });
      }

      scheduleBackground(async () => {
        try {
          await supabase.from("entry_logs").insert({
            pass_id: pass.id,
            qr_token_scanned: cleanToken,
            scan_result: "SUCCESS",
            scan_type: scanMode,
            event_id: pass.event_id || null,
            scanned_by: safeScannedByUuid,
            scanner_note: counterDetail ? `${counterTitle} issued (${counterDetail}) · by ${scannerLabel}` : `${counterTitle} issued (${scannerLabel})`,
          });
        } catch {}
      });

      return NextResponse.json({
        status: "SUCCESS",
        scan_mode: scanMode,
        counter_detail: counterDetail,
        message: `${counterTitle} Issued!`,
        attendee_name: pass.attendee_name,
        enrollment_id: pass.enrollment_id,
        pass_code: pass.pass_code,
        pass_type: pass.pass_type_name,
        entered_at: nowIso,
      });
    }

    // Gate Entry: Call atomic stored procedure verify_and_mark_entry using the canonical pass.qr_token
    const { data: rpcResult, error: rpcError } = await supabase.rpc(
      "verify_and_mark_entry" as any,
      {
        p_qr_token: pass.qr_token,
        p_scanned_by: safeScannedByUuid,
        p_event_id: eventId || null,
      }
    );

    if (!rpcError && rpcResult) {
      if (rpcResult.status === "SUCCESS") {
        scheduleBackground(() =>
          dispatchGoogleSheetSync(supabase, rpcResult.pass_code || pass.pass_code, {
            attendeeName: rpcResult.attendee_name,
            enrollmentId: rpcResult.enrollment_id,
            passType: rpcResult.pass_type,
            scannedBy: scannedBy || "Gate Scanner",
          })
        );
      }
      return NextResponse.json({ ...rpcResult, scan_mode: "ENTRY" });
    }

    // Check event mismatch in fallback
    if (eventId && (!pass.event_id || pass.event_id !== eventId)) {
      return NextResponse.json({
        status: "INVALID",
        message: `Wrong event! This pass belongs to "${pass.event_title || "another event"}", not the selected gate event.`,
        attendee_name: pass.attendee_name,
        enrollment_id: pass.enrollment_id,
        pass_code: pass.pass_code,
        pass_type: pass.pass_type_name,
        event_title: pass.event_title,
      });
    }

    // 3. Fallback in Node.js (if RPC function errored or not found)
    if (pass.entry_status === "ENTERED" || pass.status === "USED") {
      await supabase.from("entry_logs").insert({
        pass_id: pass.id,
        qr_token_scanned: cleanToken,
        scan_result: "ALREADY_USED",
        scanned_by: safeScannedByUuid,
        scanner_note: `Duplicate scan attempt (${scannerLabel})`,
      });

      return NextResponse.json({
        status: "ALREADY_USED",
        message: "Pass has already been used for entry.",
        attendee_name: pass.attendee_name,
        enrollment_id: pass.enrollment_id,
        pass_code: pass.pass_code,
        pass_type: pass.pass_type_name,
        entered_at: pass.entered_at,
      });
    }

    // Check if active
    if (pass.status !== "ACTIVE") {
      await supabase.from("entry_logs").insert({
        pass_id: pass.id,
        qr_token_scanned: cleanToken,
        scan_result: "INVALID",
        scanned_by: safeScannedByUuid,
        scanner_note: `Pass status is ${pass.status}`,
      });

      return NextResponse.json({
        status: "INVALID",
        message: `Pass is no longer active (Status: ${pass.status}).`,
      });
    }

    // Mark as ENTERED
    const nowIso = new Date().toISOString();
    const { error: updateError } = await supabase
      .from("passes")
      .update({
        entry_status: "ENTERED",
        status: "USED",
        entered_at: nowIso,
        entry_scanned_by: safeScannedByUuid,
        updated_at: nowIso,
      })
      .eq("id", pass.id)
      .eq("entry_status", "NOT_ENTERED"); // Atomic condition check

    if (updateError) {
      // Race condition detected!
      return NextResponse.json({
        status: "ALREADY_USED",
        message: "Pass has already been used for entry.",
        attendee_name: pass.attendee_name,
        enrollment_id: pass.enrollment_id,
        pass_code: pass.pass_code,
        pass_type: pass.pass_type_name,
        entered_at: pass.entered_at,
      });
    }

    // Log success and trigger Google Sheet sync non-blocking after returning HTTP response
    scheduleBackground(async () => {
      try {
        await supabase.from("entry_logs").insert({
          pass_id: pass.id,
          qr_token_scanned: cleanToken,
          scan_result: "SUCCESS",
          scanned_by: safeScannedByUuid,
          scanner_note: `Checked in (${scannerLabel})`,
        });
      } catch {}
      await dispatchGoogleSheetSync(supabase, pass.pass_code, {
        attendeeName: pass.attendee_name,
        enrollmentId: pass.enrollment_id,
        passType: pass.pass_type_name,
        scannedBy: scannedBy || "Gate Scanner",
      });
    });

    return NextResponse.json({
      status: "SUCCESS",
      message: "Valid Pass. Entry Allowed.",
      attendee_name: pass.attendee_name,
      enrollment_id: pass.enrollment_id,
      pass_code: pass.pass_code,
      pass_type: pass.pass_type_name,
      entered_at: nowIso,
    });
  } catch (err: any) {
    return NextResponse.json(
      { status: "INVALID", message: err.message || "Entry verification error." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    // Reset entry_logs and passes in Supabase
    if (isSupabaseConfigured()) {
      try {
        const supabase = createAdminClient();
        await supabase.from("entry_logs").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await supabase.from("passes").update({
          entry_status: "NOT_ENTERED",
          status: "ACTIVE",
          entered_at: null,
          entry_scanned_by: null,
          swag_claimed: false,
          swag_claimed_at: null,
          lunch_claimed: false,
          lunch_claimed_at: null,
          updated_at: new Date().toISOString(),
        }).neq("id", "00000000-0000-0000-0000-000000000000");

        await recordAuditLog({
          adminId: auth.ctx.adminId,
          adminUsername: auth.ctx.username,
          adminRole: auth.ctx.role,
          action: "ENTRY_LOGS_CLEARED",
          entityType: "entry_logs",
          ipAddress: auth.ctx.ipAddress,
        });
      } catch {
        // Table not yet migrated
      }
    }

    return NextResponse.json({
      success: true,
      message: "Entry logs cleared and all passes reset to NOT_ENTERED successfully.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to clear entry logs." },
      { status: 500 }
    );
  }
}
