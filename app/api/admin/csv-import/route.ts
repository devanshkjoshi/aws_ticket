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
import { buildSafeCsv } from "@/lib/security/csv-sanitize";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action");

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
    const body = await request.json();
    const {
      action,
      eventId,
      filename = "import.csv",
      csvText,
      columnMapping,
      importMode = "SKIP_DUPLICATES",
      allowSameFileRetry = false,
    } = body;

    if (!eventId || eventId === "ALL") {
      return NextResponse.json({ error: "Please select a specific Event before importing." }, { status: 400 });
    }
    if (!csvText || typeof csvText !== "string") {
      return NextResponse.json({ error: "CSV file content is required." }, { status: 400 });
    }

    const limits = await getCsvImportLimits();
    const byteSize = Buffer.byteLength(csvText, "utf8");
    if (byteSize > limits.maxFileSizeMb * 1024 * 1024) {
      return NextResponse.json(
        { error: `CSV exceeds maximum allowed size of ${limits.maxFileSizeMb} MB.` },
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
      const mode: CsvImportMode = validModes.includes(importMode) ? importMode : "SKIP_DUPLICATES";

      const result = await executeCsvImport({
        eventId,
        filename: String(filename).slice(0, 180),
        csvText,
        columnMapping: columnMapping || {},
        importMode: mode,
        allowSameFileRetry: Boolean(allowSameFileRetry),
        admin: {
          adminId: auth.ctx.adminId,
          username: auth.ctx.username,
          role: auth.ctx.role,
          ipAddress: auth.ctx.ipAddress,
        },
      });

      return NextResponse.json({ success: true, result }, { headers: NO_STORE_HEADERS });
    }

    return NextResponse.json({ error: "Invalid CSV import action." }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "CSV processing failed." }, { status: 400 });
  }
}
