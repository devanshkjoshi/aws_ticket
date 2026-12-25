import ExcelJS from "exceljs";
import { createAdminClient } from "@/utils/supabase/admin";
import { buildSafeCsv } from "@/lib/security/csv-sanitize";
import { generatePassCode, generateQrToken } from "@/lib/qr/generate-qr";
import { recordAuditLog } from "@/lib/admin/audit";
import type { AdminActor } from "./registration-workflow";
import { generateRegistrationCode, extractRegistrationFields } from "./registration-ingest";
import { previewCsvImport, getCsvImportLimits, type CsvImportMode } from "./csv-import";

export const VOLUNTEER_TEMPLATE_HEADERS = [
  "Full Name",
  "Email Address",
  "Mobile Number",
  "Enrollment ID",
  "Department",
  "Volunteer Role",
] as const;

export function generateVolunteerCsvTemplateString(): string {
  return buildSafeCsv([...VOLUNTEER_TEMPLATE_HEADERS], [
    [
      "Aarav Shah",
      "aarav.shah@ljku.edu.in",
      "9876543210",
      "24CS1011",
      "Computer Engineering",
      "Registration Desk",
    ],
    [
      "Diya Mehta",
      "diya.mehta@ljku.edu.in",
      "9876543211",
      "24CS1042",
      "IT Engineering",
      "Stage & Logistics",
    ],
  ]);
}

export async function generateVolunteerExcelTemplateBuffer(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "AWS Student Builder Group - LJIET";
  const sheet = workbook.addWorksheet("Volunteers");

  sheet.addRow([...VOLUNTEER_TEMPLATE_HEADERS]);
  sheet.addRow([
    "Aarav Shah",
    "aarav.shah@ljku.edu.in",
    "9876543210",
    "24CS1011",
    "Computer Engineering",
    "Registration Desk",
  ]);
  sheet.addRow([
    "Diya Mehta",
    "diya.mehta@ljku.edu.in",
    "9876543211",
    "24CS1042",
    "IT Engineering",
    "Stage & Logistics",
  ]);

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };
  sheet.columns.forEach((col) => {
    col.width = 24;
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Checks whether a booking / pass record carries the direct Volunteer tag.
 */
export function isVolunteerRecord(booking: any, pass?: any): boolean {
  const custom =
    booking?.custom_answers_json && typeof booking.custom_answers_json === "object"
      ? booking.custom_answers_json
      : null;

  if (custom && String(custom.role_tag || "").trim().toUpperCase() === "VOLUNTEER") {
    return true;
  }

  const passCategory = String(booking?.pass_category || "").trim();
  if (/^volunteer\b/i.test(passCategory)) return true;

  const resolvedPass = pass || (Array.isArray(booking?.passes) ? booking.passes[0] : booking?.passes);
  const passTypeName = String(resolvedPass?.pass_type_name || "").trim();
  if (/^volunteer\b/i.test(passTypeName)) return true;

  return false;
}

/**
 * Extracts an optional volunteer role / team label stored alongside the Volunteer tag.
 */
export function extractVolunteerRole(booking: any): string {
  const custom =
    booking?.custom_answers_json && typeof booking.custom_answers_json === "object"
      ? booking.custom_answers_json
      : null;
  if (!custom) return "";

  const candidates = [
    custom.volunteer_role,
    custom["Volunteer Role"],
    custom["Role"],
    custom["Team"],
    custom["volunteer role"],
  ];
  for (const val of candidates) {
    if (typeof val === "string" && val.trim()) {
      return val.trim();
    }
  }
  return "";
}

/**
 * Converts pasted lines (e.g. `Name, Email, Volunteer Role` or `Name<TAB>Email`)
 * into RFC-4180 CSV text with headers ready for `previewCsvImport`.
 */
export function normalizePastedVolunteerListToCsv(rawText: string): string {
  const lines = String(rawText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    throw new Error("Paste at least one volunteer line (e.g. Full Name, Email).");
  }

  const firstLower = lines[0].toLowerCase();
  const hasHeader =
    (firstLower.includes("name") && firstLower.includes("email")) ||
    firstLower.startsWith("full name") ||
    firstLower.startsWith("email");

  if (hasHeader) {
    // Normalize tab/semicolon separators if needed
    const sep = lines[0].includes("\t") ? "\t" : ",";
    if (sep === "\t") {
      return buildSafeCsv(
        lines[0].split("\t").map((c) => c.trim()),
        lines.slice(1).map((l) => l.split("\t").map((c) => c.trim()))
      );
    }
    return lines.join("\n");
  }

  const parsedRows: string[][] = [];
  for (const line of lines) {
    const parts = line
      .split(line.includes("\t") ? "\t" : line.includes(";") ? ";" : ",")
      .map((p) => p.trim());
    const name = parts[0] || "";
    const email = parts[1] || "";
    const roleOrMobile = parts[2] || "";
    const isPhone = /^\+?[0-9\s-]{8,15}$/.test(roleOrMobile);
    parsedRows.push([
      name,
      email,
      isPhone ? roleOrMobile : "",
      "",
      "",
      isPhone ? parts[3] || "" : roleOrMobile,
    ]);
  }

  return buildSafeCsv([...VOLUNTEER_TEMPLATE_HEADERS], parsedRows);
}

/**
 * Bulk-imports Volunteers into `bookings` + `passes` + `payments`, tagging every entry
 * directly with `Volunteer` (`role_tag = "VOLUNTEER"`, `pass_category = "Volunteer"`,
 * `payment_status = "VERIFIED"`, `status = "CONFIRMED"`) so they can receive
 * personalized Volunteer Certificates directly without hitting regular attendee counts.
 */
export async function executeVolunteerBulkImport(params: {
  eventId: string;
  filename: string;
  csvText: string;
  columnMapping: Record<string, string>;
  importMode?: CsvImportMode;
  admin: AdminActor;
  allowSameFileRetry?: boolean;
}): Promise<{
  importId: string | null;
  totalProcessed: number;
  inserted: number;
  skippedDuplicates: number;
  failedRows: number;
  invalidRows: number;
  reportCsv: string;
}> {
  const {
    eventId,
    filename,
    csvText,
    columnMapping,
    importMode = "SKIP_DUPLICATES",
    admin,
    allowSameFileRetry = false,
  } = params;

  const preview = await previewCsvImport({ eventId, csvText, columnMapping });
  const limits = await getCsvImportLimits();

  if (preview.duplicateFileWarning && limits.blockDuplicateFileHash && !allowSameFileRetry) {
    throw new Error(
      `This exact volunteer sheet was already imported for this event on ${preview.previousImportAt}. Enable "Allow Re-import" if needed.`
    );
  }

  if (importMode === "ADD_NEW" && preview.summary.invalidRecords > 0) {
    throw new Error(
      `Add New mode requires all rows to be valid (${preview.summary.invalidRecords} invalid rows detected).`
    );
  }

  const supabase = createAdminClient();
  const { data: ev } = await supabase
    .from("events")
    .select("id, title")
    .eq("id", eventId)
    .maybeSingle();

  let importId: string | null = null;
  try {
    const { data: impRow } = await supabase
      .from("csv_imports")
      .insert({
        event_id: eventId,
        filename: `[VOLUNTEER] ${filename}`.slice(0, 180),
        file_hash: preview.fileHash,
        admin_username: admin.username,
        import_mode: `VOLUNTEER_${importMode}`,
        column_mapping_json: columnMapping,
        total_rows: preview.summary.totalRecords,
        valid_rows: preview.summary.validRecords,
      })
      .select("id")
      .single();
    importId = impRow?.id || null;
  } catch {
    // Graceful if csv_imports not present
  }

  let inserted = 0;
  let skippedDuplicates = 0;
  let failedRows = 0;
  let invalidRows = 0;
  const reportItems: Array<{ rowNumber: number; name: string; email: string; outcome: string; reason: string }> = [];

  for (const row of preview.rows) {
    if (row.status === "INVALID") {
      invalidRows++;
      reportItems.push({
        rowNumber: row.rowNumber,
        name: row.mapped.fullName || "-",
        email: row.mapped.email || "-",
        outcome: "INVALID",
        reason: row.errors.join("; "),
      });
      continue;
    }

    if (row.status === "DUPLICATE") {
      skippedDuplicates++;
      reportItems.push({
        rowNumber: row.rowNumber,
        name: row.mapped.fullName || "-",
        email: row.mapped.email || "-",
        outcome: "SKIPPED_DUPLICATE",
        reason: row.duplicateReason || "Duplicate registration",
      });
      continue;
    }

    const extracted = extractRegistrationFields(row.raw, columnMapping);
    const customAnswersMap: Record<string, string> = {
      role_tag: "VOLUNTEER",
    };

    let volunteerRole = "";
    for (const r of extracted.customResponses) {
      if (r.value !== "") {
        customAnswersMap[r.label] = r.value;
        if (!volunteerRole && /^(volunteer\s*role|role|team|committee|duty)$/i.test(r.label.trim())) {
          volunteerRole = r.value;
        }
      }
    }
    if (volunteerRole) {
      customAnswersMap.volunteer_role = volunteerRole;
    }

    const registrationCode = generateRegistrationCode();
    const resolvedEnrollmentId = extracted.enrollmentId || registrationCode;
    const nowIso = new Date().toISOString();

    const { data: bookingRow, error: bookingErr } = await supabase
      .from("bookings")
      .insert({
        event_id: eventId,
        pass_type_id: null,
        registration_code: registrationCode,
        registration_source: "CSV_IMPORT",
        csv_import_id: importId,
        full_name: extracted.fullName,
        enrollment_id: resolvedEnrollmentId,
        college_institution: extracted.collegeInstitution || "LJIET",
        department: extracted.department || "General",
        year_semester: extracted.yearSemester || "1st Year",
        mobile_number: extracted.mobileNumber || "0000000000",
        email: extracted.email,
        pass_category: "Volunteer",
        num_passes: 1,
        amount: 0,
        base_amount: 0,
        currency: "INR",
        status: "CONFIRMED",
        payment_status: "VERIFIED",
        verified_by_name: admin.username,
        verified_at: nowIso,
        ticket_status: "GENERATED",
        email_status: "NOT_SENT",
        upi_transaction_id: "VOLUNTEER",
        submitted_at: nowIso,
        custom_answers_json: customAnswersMap,
        raw_submission_json: row.raw,
      })
      .select("id")
      .single();

    if (bookingErr || !bookingRow) {
      if (bookingErr?.code === "23505") {
        skippedDuplicates++;
        reportItems.push({
          rowNumber: row.rowNumber,
          name: extracted.fullName,
          email: extracted.email,
          outcome: "SKIPPED_DUPLICATE",
          reason: "Duplicate constraint triggered.",
        });
      } else {
        failedRows++;
        reportItems.push({
          rowNumber: row.rowNumber,
          name: extracted.fullName,
          email: extracted.email,
          outcome: "FAILED",
          reason: bookingErr?.message || "Failed to create volunteer booking.",
        });
      }
      continue;
    }

    const passCode = generatePassCode();
    const qrToken = generateQrToken();
    const { error: passErr } = await supabase.from("passes").insert({
      booking_id: bookingRow.id,
      event_id: eventId,
      event_title: ev?.title || "AWS Student Builder Group",
      pass_code: passCode,
      qr_token: qrToken,
      attendee_name: extracted.fullName,
      enrollment_id: resolvedEnrollmentId,
      pass_type_name: "Volunteer",
      status: "ACTIVE",
      entry_status: "NOT_ENTERED",
    });

    if (passErr) {
      failedRows++;
      reportItems.push({
        rowNumber: row.rowNumber,
        name: extracted.fullName,
        email: extracted.email,
        outcome: "FAILED",
        reason: passErr.message || "Booking created but volunteer pass failed.",
      });
      continue;
    }

    await supabase.from("payments").insert({
      booking_id: bookingRow.id,
      provider: "volunteer_exempt",
      provider_order_id: `VOL_${registrationCode}`,
      amount: 0,
      currency: "INR",
      status: "SUCCESS",
      verification_status: "VERIFIED",
      verified_by: admin.username,
      verified_at: nowIso,
      raw_payload: { role_tag: "VOLUNTEER", volunteer_role: volunteerRole || undefined },
    });

    inserted++;
    reportItems.push({
      rowNumber: row.rowNumber,
      name: extracted.fullName,
      email: extracted.email,
      outcome: "IMPORTED_VOLUNTEER",
      reason: volunteerRole ? `Volunteer (${volunteerRole})` : "Tagged Volunteer",
    });
  }

  if (importId) {
    await supabase
      .from("csv_imports")
      .update({
        inserted_rows: inserted,
        skipped_duplicates: skippedDuplicates,
        failed_rows: failedRows,
        invalid_rows: invalidRows,
        report_rows_json: reportItems,
      })
      .eq("id", importId);
  }

  await recordAuditLog({
    adminId: admin.adminId,
    adminUsername: admin.username,
    adminRole: admin.role,
    action: "VOLUNTEER_BULK_IMPORTED",
    entityType: "csv_import",
    entityId: importId || undefined,
    eventId,
    details: {
      filename,
      totalProcessed: preview.summary.totalRecords,
      inserted,
      skippedDuplicates,
      failedRows,
      invalidRows,
    },
    ipAddress: admin.ipAddress,
  });

  const reportCsv = buildSafeCsv(
    ["Row Number", "Name", "Email", "Outcome", "Reason"],
    reportItems.map((r) => [r.rowNumber, r.name, r.email, r.outcome, r.reason])
  );

  return {
    importId,
    totalProcessed: preview.summary.totalRecords,
    inserted,
    skippedDuplicates,
    failedRows,
    invalidRows,
    reportCsv,
  };
}
