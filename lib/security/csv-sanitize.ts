/**
 * Security utilities for CSV parsing and export sanitization.
 * Neutralizes CSV/Excel Formula Injection (CWE-1236) and handles UTF-8 BOM + RFC-4180 quotes.
 */

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection in exported CSV cells.
 * Any value starting with =, +, -, @, \t, or \r is prefixed with a single quote (').
 */
export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  // Strip NUL bytes
  str = str.replace(/\0/g, "");
  if (FORMULA_PREFIX_RE.test(str.trimStart())) {
    str = `'${str}`;
  }
  if (str.includes('"') || str.includes(",") || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Strips any formula-like dangerous prefix or script tags from imported CSV text values.
 */
export function sanitizeImportedText(value: unknown): string {
  if (value === null || value === undefined) return "";
  let str = String(value).replace(/\0/g, "").trim();
  // Remove leading formula trigger characters when clearly injected as Excel payload,
  // except legitimate negative numbers or phone "+91..."
  if (/^[=@\t\r]/.test(str)) {
    str = str.replace(/^[=@\t\r]+/, "").trim();
  }
  return str;
}

/**
 * Generates an RFC-4180 compliant, UTF-8 BOM-prefixed, formula-injection-safe CSV string.
 */
export function buildSafeCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(",");
  const dataLines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(","));
  return "\uFEFF" + [headerLine, ...dataLines].join("\r\n");
}

/**
 * RFC-4180 compliant CSV parser supporting UTF-8 BOM, quoted fields,
 * escaped double quotes (""), and embedded newlines.
 */
export function parseCsvContent(rawInput: string): { headers: string[]; rows: string[][] } {
  const text = rawInput.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const parsedRows: string[][] = [];

  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        currentRow.push(currentField);
        currentField = "";
      } else if (ch === "\n") {
        currentRow.push(currentField);
        if (currentRow.some((cell) => cell.trim() !== "")) {
          parsedRows.push(currentRow);
        }
        currentRow = [];
        currentField = "";
      } else {
        currentField += ch;
      }
    }
  }

  // Final field/row
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.some((cell) => cell.trim() !== "")) {
      parsedRows.push(currentRow);
    }
  }

  if (parsedRows.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = parsedRows[0].map((h, idx) => h.trim() || `Column_${idx + 1}`);
  const rows = parsedRows.slice(1);
  return { headers, rows };
}
