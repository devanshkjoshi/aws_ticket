import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import {
  previewCsvImport,
  executeCsvImport,
  generateCsvTemplateString,
  getCsvImportLimits,
  CSV_SYSTEM_FIELDS,
  type CsvImportMode,
} from "@/lib/services/csv-import";
import {
  executeVolunteerBulkImport,
  generateVolunteerCsvTemplateString,
  generateVolunteerExcelTemplateBuffer,
  normalizePastedVolunteerListToCsv,
} from "@/lib/services/volunteer-import";
import { buildSafeCsv } from "@/lib/security/csv-sanitize";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";
import {
  parseExcelBufferToCsv,
  generateExcelTemplateBuffer,
} from "@/lib/services/excel-parser";
import { fetchGoogleSheetAsCsv } from "@/lib/services/google-sheet";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action");

  if (action === "volunteer_xlsx_template") {
    const buf = await generateVolunteerExcelTemplateBuffer();
    return new Response(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="aws_sbg_volunteers_template.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  }

  if (action === "volunteer_template") {
    const csv = generateVolunteerCsvTemplateString();
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="aws_sbg_volunteers_template.csv"',
        "Cache-Control": "no-store",
      },
    });
  }

  if (action === "xlsx_template") {
    const buf = await generateExcelTemplateBuffer();
    return new Response(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="aws_sbg_attendees_template.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  }

  if (action === "template") {
    const csv = generateCsvTemplateString();
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="aws_sbg_registrations_template.csv"',
        "Cache-Control": "no-store",
      },
    });
  }

  if (action === "download_report") {
    const importId = searchParams.get("importId");
    if (!importId || !isSupabaseConfigured()) {
      return NextResponse.json({ error: "Import ID required." }, { status: 400 });
    }
    const supabase = createAdminClient();
    const { data: imp } = await supabase
      .from("csv_imports")
      .select("filename, report_rows_json")
      .eq("id", importId)
      .single();

    if (!imp) return NextResponse.json({ error: "Import record not found." }, { status: 404 });

    const rows = Array.isArray(imp.report_rows_json) ? imp.report_rows_json : [];
    const csv = buildSafeCsv(
      ["Row Number", "Name", "Email", "Outcome", "Reason"],
      rows.map((r: any) => [r.rowNumber, r.name, r.email, r.outcome, r.reason])
    );

    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="import_report_${importId.slice(0, 8)}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { history: [], systemFields: CSV_SYSTEM_FIELDS, limits: { maxFileSizeMb: 10, maxRowsPerImport: 5000 } },
      { headers: NO_STORE_HEADERS }
    );
  }

  try {
    const supabase = createAdminClient();
    const limits = await getCsvImportLimits();
    const { data: history, error } = await supabase
      .from("csv_imports")
      .select("*, events(id, title)")
      .order("created_at", { ascending: false })
      .limit(40);

    return NextResponse.json(
      {
        history: error ? [] : history || [],
        systemFields: CSV_SYSTEM_FIELDS,
        limits,
        migrationRequired: Boolean(error),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 500 });
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    let action = "";
    let eventId = "";
    let filename = "import.csv";
    let csvText = "";
    let columnMapping: Record<string, string> | undefined;
    let importMode: string = "SKIP_DUPLICATES";
    let importType: "attendee" | "volunteer" = "attendee";
    let allowSameFileRetry = false;
    let googleSheetUrl = "";

    const limits = await getCsvImportLimits();
    const maxBytes = limits.maxFileSizeMb * 1024 * 1024;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      action = String(formData.get("action") || "preview");
      eventId = String(formData.get("eventId") || "");
      importMode = String(formData.get("importMode") || "SKIP_DUPLICATES");
      importType = String(formData.get("importType") || "") === "volunteer" ? "volunteer" : "attendee";
      allowSameFileRetry = String(formData.get("allowSameFileRetry") || "") === "true";

      const rawMap = formData.get("columnMapping");
      if (typeof rawMap === "string" && rawMap.trim()) {
        try {
          columnMapping = JSON.parse(rawMap);
        } catch {}
      }

      const file = formData.get("file");
      if (file && file instanceof File) {
        filename = file.name || "import.xlsx";
        if (file.size > maxBytes) {
          return NextResponse.json(
            { error: `File exceeds maximum allowed size of ${limits.maxFileSizeMb} MB.` },
            { status: 413 }
          );
        }
        const lowerName = filename.toLowerCase();
        if (lowerName.endsWith(".xls")) {
          return NextResponse.json(
            { error: "Legacy .xls format is not supported. Please save as .xlsx or .csv." },
            { status: 400 }
          );
        }
        if (lowerName.endsWith(".xlsx")) {
          const ab = await file.arrayBuffer();
          csvText = await parseExcelBufferToCsv(ab);
        } else {
          csvText = await file.text();
        }
      } else {
        csvText = String(formData.get("csvText") || "");
        const pastedText = String(formData.get("pastedText") || "");
        if (!csvText && pastedText.trim()) {
          csvText = normalizePastedVolunteerListToCsv(pastedText);
          filename = "pasted-volunteers.csv";
        } else {
          filename = String(formData.get("filename") || filename);
        }
        googleSheetUrl = String(formData.get("googleSheetUrl") || "");
      }
    } else {
      const body = await request.json();
      action = body.action;
      eventId = body.eventId;
      filename = body.filename || filename;
      csvText = body.csvText || "";
      googleSheetUrl = body.googleSheetUrl || "";
      columnMapping = body.columnMapping;
      importMode = body.importMode || "SKIP_DUPLICATES";
      importType = body.importType === "volunteer" ? "volunteer" : "attendee";
      allowSameFileRetry = Boolean(body.allowSameFileRetry);

      if (!csvText && typeof body.pastedText === "string" && body.pastedText.trim()) {
        csvText = normalizePastedVolunteerListToCsv(body.pastedText);
        filename = "pasted-volunteers.csv";
      } else if (!csvText && googleSheetUrl) {
        const fetched = await fetchGoogleSheetAsCsv(googleSheetUrl);
        csvText = fetched.csvText;
        filename = `google-sheet-${fetched.spreadsheetId.slice(0, 8)}-${fetched.gid}.csv`;
      } else if (!csvText && typeof body.xlsxBase64 === "string" && body.xlsxBase64) {
        const buf = Buffer.from(body.xlsxBase64, "base64");
        if (buf.byteLength > maxBytes) {
          return NextResponse.json(
            { error: `Excel file exceeds maximum allowed size of ${limits.maxFileSizeMb} MB.` },
            { status: 413 }
          );
        }
        csvText = await parseExcelBufferToCsv(buf);
      }
    }

    if (!eventId || eventId === "ALL") {
      return NextResponse.json({ error: "Please select a specific Event before importing." }, { status: 400 });
    }
    if (!csvText || typeof csvText !== "string") {
      return NextResponse.json({ error: "Excel (.xlsx) or CSV file content is required." }, { status: 400 });
    }

    const byteSize = Buffer.byteLength(csvText, "utf8");
    if (byteSize > maxBytes) {
      return NextResponse.json(
        { error: `File exceeds maximum allowed size of ${limits.maxFileSizeMb} MB.` },
        { status: 413 }
      );
    }

    if (action === "preview") {
      const preview = await previewCsvImport({
        eventId,
        csvText,
        columnMapping,
      });
      return NextResponse.json({ success: true, preview }, { headers: NO_STORE_HEADERS });
    }

    if (action === "confirm") {
      const validModes: CsvImportMode[] = ["ADD_NEW", "SKIP_DUPLICATES", "IMPORT_VALID"];
      const mode: CsvImportMode = validModes.includes(importMode as CsvImportMode)
        ? (importMode as CsvImportMode)
        : "SKIP_DUPLICATES";

      const adminActor = {
        adminId: auth.ctx.adminId,
        username: auth.ctx.username,
        role: auth.ctx.role,
        ipAddress: auth.ctx.ipAddress,
      };

      const result =
        importType === "volunteer"
          ? await executeVolunteerBulkImport({
              eventId,
              filename: String(filename).slice(0, 180),
              csvText,
              columnMapping: columnMapping || {},
              importMode: mode,
              allowSameFileRetry: Boolean(allowSameFileRetry),
              admin: adminActor,
            })
          : await executeCsvImport({
              eventId,
              filename: String(filename).slice(0, 180),
              csvText,
              columnMapping: columnMapping || {},
              importMode: mode,
              allowSameFileRetry: Boolean(allowSameFileRetry),
              admin: adminActor,
            });

      return NextResponse.json({ success: true, result }, { headers: NO_STORE_HEADERS });
    }

    return NextResponse.json({ error: "Invalid CSV import action." }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "CSV processing failed." }, { status: 400 });
  }
}
