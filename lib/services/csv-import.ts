import crypto from "crypto";
import { createAdminClient } from "@/utils/supabase/admin";
import { parseCsvContent, buildSafeCsv, sanitizeImportedText } from "@/lib/security/csv-sanitize";
import { validateIndianMobileNumber } from "@/lib/validators";
import { ingestRegistration, extractRegistrationFields } from "./registration-ingest";
import { recordAuditLog } from "@/lib/admin/audit";
import type { AdminActor } from "./registration-workflow";

export type CsvImportMode = "ADD_NEW" | "SKIP_DUPLICATES" | "IMPORT_VALID";

export interface CsvRowPreview {
  rowNumber: number;
  raw: Record<string, string>;
  mapped: {
    fullName: string;
    email: string;
    mobileNumber: string;
    enrollmentId: string;
    collegeInstitution: string;
    department: string;
    yearSemester: string;
    passCategory: string;
    numPasses: number;
    amount: number | null;
    upiTransactionId: string;
    paymentScreenshotUrl: string;
  };
  status: "VALID" | "INVALID" | "DUPLICATE";
  errors: string[];
  duplicateReason?: string;
}

export interface CsvPreviewResult {
  fileHash: string;
  duplicateFileWarning: boolean;
  previousImportAt?: string | null;
  headers: string[];
  suggestedMapping: Record<string, string>;
  summary: {
    totalRecords: number;
    validRecords: number;
    invalidRecords: number;
    duplicateRecords: number;
    missingRequiredRecords: number;
  };
  rows: CsvRowPreview[];
}

export const CSV_SYSTEM_FIELDS = [
  { key: "fullName", label: "Attendee Name", required: true },
  { key: "email", label: "Email Address", required: true },
  { key: "mobileNumber", label: "Mobile Number", required: false },
  { key: "enrollmentId", label: "Source / Enrollment ID", required: false },
  { key: "collegeInstitution", label: "College / Institution", required: false },
  { key: "department", label: "Department / Branch", required: false },
  { key: "yearSemester", label: "Semester / Year", required: false },
  { key: "passCategory", label: "Pass Category", required: false },
  { key: "numPasses", label: "Number of Passes", required: false },
  { key: "amount", label: "Payment Amount", required: false },
  { key: "upiTransactionId", label: "UPI Reference / Transaction ID", required: false },
  { key: "paymentScreenshotUrl", label: "Payment Screenshot URL", required: false },
] as const;

export const CSV_TEMPLATE_HEADERS = [
  "Full Name",
  "Email Address",
  "Mobile Number",
  "Enrollment ID",
  "College / Institution",
  "Department",
  "Semester / Year",
  "Pass Category",
  "Number of Passes",
  "Payment Amount",
  "UPI Transaction ID",
  "Payment Screenshot URL",
];

export function generateCsvTemplateString(): string {
  return buildSafeCsv(CSV_TEMPLATE_HEADERS, [
    [
      "Riya Patel",
      "riya.patel@ljku.edu.in",
      "9876543210",
      "24CS1021",
      "LJIET",
      "Computer Engineering",
      "5th Sem",
      "Workshop Pass",
      "1",
      "99",
      "432198765432",
      "https://example.com/receipt.png",
    ],
  ]);
}

export async function getCsvImportLimits(): Promise<{
  maxFileSizeMb: number;
  maxRowsPerImport: number;
  blockDuplicateFileHash: boolean;
}> {
  try {
    const supabase = createAdminClient();
    const { data } = await supabase
      .from("app_settings")
      .select("value_json")
      .eq("key", "csv_import_limits")
      .maybeSingle();

    if (data?.value_json) {
      return {
        maxFileSizeMb: Number(data.value_json.maxFileSizeMb) || 10,
        maxRowsPerImport: Number(data.value_json.maxRowsPerImport) || 5000,
        blockDuplicateFileHash: data.value_json.blockDuplicateFileHash !== false,
      };
    }
  } catch {
    // defaults
  }
  return { maxFileSizeMb: 10, maxRowsPerImport: 5000, blockDuplicateFileHash: true };
}

export function suggestColumnMapping(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  const patterns: Array<[string, RegExp]> = [
    ["fullName", /^(full\s*name|name|attendee\s*name|student\s*name|participant)$/i],
    ["email", /^(e-?mail(\s*address)?|mail|student\s*email)$/i],
    ["mobileNumber", /^(mobile(\s*number)?|phone(\s*number)?|contact(\s*number)?|whatsapp)$/i],
    ["enrollmentId", /^(enrollment(\s*(id|no|number))?|roll\s*(no|number)|source\s*(id|registration\s*id)|reg\s*id)$/i],
    ["collegeInstitution", /^(college(\s*\/?\s*institution)?|institution|university|institute)$/i],
    ["department", /^(department|branch|dept|stream)$/i],
    ["yearSemester", /^(semester(\s*\/?\s*year)?|year(\s*\/?\s*semester)?|sem|year)$/i],
    ["passCategory", /^(pass\s*(category|type)|ticket\s*(type|tier)|category)$/i],
    ["numPasses", /^(number\s*of\s*passes|num\s*passes|passes|qty|quantity)$/i],
    ["amount", /^(payment\s*amount|amount(\s*paid)?|fee|price|total)$/i],
    ["upiTransactionId", /^(upi\s*(transaction\s*id|ref(erence)?)|transaction\s*id|utr(\s*number)?|txn\s*id|payment\s*ref(erence)?)$/i],
    ["paymentScreenshotUrl", /^(payment\s*screenshot(\s*url)?|screenshot(\s*url)?|receipt(\s*url)?)$/i],
  ];

  for (const h of headers) {
    const clean = h.trim();
    for (const [sysKey, re] of patterns) {
      if (re.test(clean) && !Object.values(mapping).includes(sysKey)) {
        mapping[h] = sysKey;
        break;
      }
    }
  }
  return mapping;
}

export function computeFileHash(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

export async function previewCsvImport(params: {
  eventId: string;
  csvText: string;
  columnMapping?: Record<string, string>;
}): Promise<CsvPreviewResult> {
  const { eventId, csvText, columnMapping } = params;
  const limits = await getCsvImportLimits();

  const fileHash = computeFileHash(csvText);
  const { headers, rows } = parseCsvContent(csvText);

  if (headers.length === 0) {
    throw new Error("CSV file appears empty or missing header row.");
  }
  if (rows.length > limits.maxRowsPerImport) {
    throw new Error(
      `CSV contains ${rows.length} rows, which exceeds the configured maximum of ${limits.maxRowsPerImport} rows.`
    );
  }

  const effectiveMapping =
    columnMapping && Object.keys(columnMapping).length > 0
      ? columnMapping
      : suggestColumnMapping(headers);

  const supabase = createAdminClient();

  // Check if same file hash was imported before for this event
  let duplicateFileWarning = false;
  let previousImportAt: string | null = null;
  try {
    const { data: prevImport } = await supabase
      .from("csv_imports")
      .select("created_at")
      .eq("event_id", eventId)
      .eq("file_hash", fileHash)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (prevImport) {
      duplicateFileWarning = true;
      previousImportAt = prevImport.created_at;
    }
  } catch {}

  // Fetch existing registrations for this event to detect duplicates accurately
  const { data: existingBookings } = await supabase
    .from("bookings")
    .select("email, enrollment_id, upi_transaction_id, registration_code")
    .eq("event_id", eventId);

  const existingEmails = new Set<string>();
  const existingEnrollments = new Set<string>();
  const existingTxns = new Set<string>();

  for (const b of existingBookings || []) {
    if (b.email) existingEmails.add(b.email.trim().toLowerCase());
    if (b.enrollment_id) existingEnrollments.add(b.enrollment_id.trim().toUpperCase());
    if (b.upi_transaction_id) existingTxns.add(b.upi_transaction_id.trim().toUpperCase());
  }

  const seenEmailsInFile = new Set<string>();
  const seenTxnsInFile = new Set<string>();
  const seenIdsInFile = new Set<string>();

  let validRecords = 0;
  let invalidRecords = 0;
  let duplicateRecords = 0;
  let missingRequiredRecords = 0;

  const previewRows: CsvRowPreview[] = rows.map((cells, idx) => {
    const rowNumber = idx + 2; // 1-indexed including header row
    const rawObj: Record<string, string> = {};
    headers.forEach((h, cIdx) => {
      rawObj[h] = sanitizeImportedText(cells[cIdx] ?? "");
    });

    const mapped = extractRegistrationFields(rawObj, effectiveMapping);
    const errors: string[] = [];
    let missingReq = false;

    if (!mapped.fullName) {
      errors.push("Missing required Full Name");
      missingReq = true;
    }
    if (!mapped.email) {
      errors.push("Missing required Email Address");
      missingReq = true;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mapped.email)) {
      errors.push(`Invalid email format (${mapped.email})`);
    }

    if (mapped.mobileNumber) {
      const mobileRes = validateIndianMobileNumber(mapped.mobileNumber);
      if (!mobileRes.isValid && mapped.mobileNumber.length < 7) {
        errors.push(`Invalid mobile number (${mapped.mobileNumber})`);
      }
    }

    if (mapped.amount !== null && mapped.amount < 0) {
      errors.push("Payment amount cannot be negative");
    }

    if (missingReq) missingRequiredRecords++;

    // Duplicate detection
    let duplicateReason: string | undefined;
    const cleanEmail = mapped.email.toLowerCase();
    const cleanTxn = mapped.upiTransactionId.trim().toUpperCase();
    const cleanEnroll = mapped.enrollmentId.trim().toUpperCase();

    if (cleanEmail && existingEmails.has(cleanEmail)) {
      duplicateReason = `Email already exists in event (${cleanEmail})`;
    } else if (cleanEmail && seenEmailsInFile.has(cleanEmail)) {
      duplicateReason = `Duplicate email inside CSV (${cleanEmail})`;
    } else if (cleanTxn && existingTxns.has(cleanTxn)) {
      duplicateReason = `Transaction ID already exists in event (${cleanTxn})`;
    } else if (cleanTxn && seenTxnsInFile.has(cleanTxn)) {
      duplicateReason = `Duplicate Transaction ID inside CSV (${cleanTxn})`;
    } else if (cleanEnroll && existingEnrollments.has(cleanEnroll)) {
      duplicateReason = `Source/Enrollment ID already exists in event (${cleanEnroll})`;
    } else if (cleanEnroll && seenIdsInFile.has(cleanEnroll)) {
      duplicateReason = `Duplicate Source/Enrollment ID inside CSV (${cleanEnroll})`;
    }

    if (cleanEmail) seenEmailsInFile.add(cleanEmail);
    if (cleanTxn) seenTxnsInFile.add(cleanTxn);
    if (cleanEnroll) seenIdsInFile.add(cleanEnroll);

    let status: "VALID" | "INVALID" | "DUPLICATE" = "VALID";
    if (errors.length > 0) {
      status = "INVALID";
      invalidRecords++;
    } else if (duplicateReason) {
      status = "DUPLICATE";
      duplicateRecords++;
    } else {
      validRecords++;
    }

    return {
      rowNumber,
      raw: rawObj,
      mapped: {
        fullName: mapped.fullName,
        email: mapped.email,
        mobileNumber: mapped.mobileNumber,
        enrollmentId: mapped.enrollmentId,
        collegeInstitution: mapped.collegeInstitution,
        department: mapped.department,
        yearSemester: mapped.yearSemester,
        passCategory: mapped.passCategory,
        numPasses: mapped.numPasses,
        amount: mapped.amount,
        upiTransactionId: mapped.upiTransactionId,
        paymentScreenshotUrl: mapped.paymentScreenshotUrl,
      },
      status,
      errors,
      duplicateReason,
    };
  });

  return {
    fileHash,
    duplicateFileWarning,
    previousImportAt,
    headers,
    suggestedMapping: effectiveMapping,
    summary: {
      totalRecords: previewRows.length,
      validRecords,
      invalidRecords,
      duplicateRecords,
      missingRequiredRecords,
    },
    rows: previewRows,
  };
}

export async function executeCsvImport(params: {
  eventId: string;
  filename: string;
  csvText: string;
  columnMapping: Record<string, string>;
  importMode: CsvImportMode;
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
    importMode,
    admin,
    allowSameFileRetry = false,
  } = params;

  const preview = await previewCsvImport({ eventId, csvText, columnMapping });
  const limits = await getCsvImportLimits();

  if (preview.duplicateFileWarning && limits.blockDuplicateFileHash && !allowSameFileRetry) {
    throw new Error(
      `This exact CSV file was already imported for this event on ${preview.previousImportAt}. Enable "Allow Re-import" if you intentionally want to import remaining new rows.`
    );
  }

  if (importMode === "ADD_NEW" && preview.summary.invalidRecords > 0) {
    throw new Error(
      `Add New mode requires all rows to be valid (${preview.summary.invalidRecords} invalid rows detected). Switch to "Import Valid Rows" or fix the CSV.`
    );
  }

  const supabase = createAdminClient();

  // Create import batch record first
  let importId: string | null = null;
  try {
    const { data: impRow } = await supabase
      .from("csv_imports")
      .insert({
        event_id: eventId,
        filename,
        file_hash: preview.fileHash,
        admin_username: admin.username,
        import_mode: importMode,
        column_mapping_json: columnMapping,
        total_rows: preview.summary.totalRecords,
        valid_rows: preview.summary.validRecords,
      })
      .select("id")
      .single();
    importId = impRow?.id || null;
  } catch {
    // Graceful if csv_imports table not yet migrated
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

    const res = await ingestRegistration({
      eventId,
      source: "CSV_IMPORT",
      csvImportId: importId,
      rawFields: row.raw,
      fieldMapping: columnMapping,
    });

    if (res.status === "INSERTED") {
      inserted++;
    } else if (res.status === "SKIPPED_DUPLICATE") {
      skippedDuplicates++;
      reportItems.push({
        rowNumber: row.rowNumber,
        name: row.mapped.fullName || "-",
        email: row.mapped.email || "-",
        outcome: "SKIPPED_DUPLICATE",
        reason: res.reason || "Duplicate record",
      });
    } else {
      failedRows++;
      reportItems.push({
        rowNumber: row.rowNumber,
        name: row.mapped.fullName || "-",
        email: row.mapped.email || "-",
        outcome: "FAILED",
        reason: res.reason || "Database insertion failed",
      });
    }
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
    action: "CSV_IMPORT_COMPLETED",
    entityType: "csv_import",
    entityId: importId || undefined,
    eventId,
    details: {
      filename,
      importMode,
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
