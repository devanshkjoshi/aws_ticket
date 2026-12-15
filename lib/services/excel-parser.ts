import ExcelJS from "exceljs";
import { CSV_TEMPLATE_HEADERS } from "./csv-import";

function formatExcelCellValue(raw: ExcelJS.CellValue): string {
  if (raw === null || raw === undefined) return "";
  if (typeof raw === "string") return raw.trim();
  if (typeof raw === "number" || typeof raw === "boolean") return String(raw);
  if (raw instanceof Date) {
    return raw.toISOString().split("T")[0];
  }
  if (typeof raw === "object") {
    if ("richText" in raw && Array.isArray(raw.richText)) {
      return raw.richText.map((part) => part.text || "").join("").trim();
    }
    if ("text" in raw && typeof raw.text === "string") {
      return raw.text.trim();
    }
    if ("hyperlink" in raw && typeof raw.hyperlink === "string") {
      return raw.hyperlink.trim();
    }
    if ("result" in raw && raw.result !== undefined) {
      return formatExcelCellValue(raw.result as ExcelJS.CellValue);
    }
  }
  return String(raw).trim();
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Parses an `.xlsx` workbook buffer (first non-empty worksheet) into RFC-4180 CSV text
 * so it can flow through the existing validation, duplicate check, and import pipeline.
 */
export async function parseExcelBufferToCsv(input: Buffer | Uint8Array | ArrayBuffer): Promise<string> {
  const workbook = new ExcelJS.Workbook();
  const nodeBuf = Buffer.isBuffer(input)
    ? input
    : input instanceof Uint8Array
      ? Buffer.from(input)
      : Buffer.from(new Uint8Array(input));

  await workbook.xlsx.load(nodeBuf as any);

  const sheet =
    workbook.worksheets.find((ws) => ws.rowCount > 0) || workbook.worksheets[0];

  if (!sheet) {
    throw new Error("Excel workbook has no worksheets.");
  }

  const lines: string[] = [];
  let maxCols = 0;

  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const rawValues = Array.isArray(row.values) ? row.values.slice(1) : [];
    const cells = rawValues.map((v) => formatExcelCellValue(v));

    if (rowNumber === 1) {
      while (cells.length > 0 && !cells[cells.length - 1]) {
        cells.pop();
      }
      maxCols = cells.length;
    }

    const colCount = Math.max(maxCols, cells.length);
    const normalized: string[] = [];
    for (let i = 0; i < colCount; i++) {
      normalized.push(cells[i] || "");
    }

    if (normalized.some((c) => c.length > 0)) {
      lines.push(normalized.slice(0, maxCols || normalized.length).map(escapeCsvCell).join(","));
    }
  });

  if (lines.length === 0) {
    throw new Error("Excel sheet is empty.");
  }

  return lines.join("\r\n");
}

/**
 * Generates a clean starter `.xlsx` template with standard registration columns.
 */
export async function generateExcelTemplateBuffer(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "AWS Student Builder Group - LJIET";
  const sheet = workbook.addWorksheet("Attendees");

  sheet.addRow([...CSV_TEMPLATE_HEADERS]);
  sheet.addRow([
    "Riya Patel",
    "riya.patel@ljku.edu.in",
    "9876543210",
    "24CS1021",
    "LJIET",
    "Computer Engineering",
    "5th Sem",
    "Workshop Pass",
    1,
    99,
    "432198765432",
    "https://example.com/receipt.png",
  ]);

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF16191F" },
  };

  sheet.columns.forEach((col, i) => {
    const headerLen = CSV_TEMPLATE_HEADERS[i]?.length || 14;
    col.width = Math.max(16, headerLen + 4);
  });

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}
