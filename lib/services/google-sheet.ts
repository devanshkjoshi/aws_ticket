export interface ParsedGoogleSheetRef {
  spreadsheetId: string;
  gid: string;
  canonicalUrl: string;
}

/**
 * Extracts spreadsheet ID and sheet GID from a Google Sheets URL.
 * Strictly allows docs.google.com/spreadsheets URLs to prevent SSRF.
 */
export function parseGoogleSheetUrl(input: string): ParsedGoogleSheetRef | null {
  const raw = String(input || "").trim();
  if (!raw) return null;

  try {
    const url = new URL(raw);
    if (url.hostname !== "docs.google.com") return null;
    const match = url.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,})/);
    if (!match) return null;

    const spreadsheetId = match[1];
    let gid = url.searchParams.get("gid") || "";
    if (!gid && url.hash) {
      const hashMatch = url.hash.match(/gid=(\d+)/);
      if (hashMatch) gid = hashMatch[1];
    }
    if (!gid) gid = "0";

    return {
      spreadsheetId,
      gid,
      canonicalUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit#gid=${gid}`,
    };
  } catch {
    return null;
  }
}

/**
 * Extracts either a Google Sheet ID/GID or a Google Form ID from a pasted URL or raw ID.
 */
export function extractGoogleSourceId(input: string): {
  id: string;
  gid: string | null;
  kind: "sheet" | "form" | "raw";
} | null {
  const raw = String(input || "").trim();
  if (!raw) return null;

  const sheetRef = parseGoogleSheetUrl(raw);
  if (sheetRef) {
    return { id: sheetRef.spreadsheetId, gid: sheetRef.gid, kind: "sheet" };
  }

  try {
    const url = new URL(raw);
    if (url.hostname === "docs.google.com") {
      const formMatch = url.pathname.match(/\/forms\/d\/(?:e\/)?([a-zA-Z0-9_-]{10,})/);
      if (formMatch) {
        return { id: formMatch[1], gid: null, kind: "form" };
      }
    }
  } catch {
    // Raw ID supplied
  }

  return { id: raw, gid: null, kind: "raw" };
}

/**
 * Fetches a publicly shared ("Anyone with the link -> Viewer") Google Sheet tab as CSV.
 */
export async function fetchGoogleSheetAsCsv(sheetUrl: string): Promise<{
  csvText: string;
  spreadsheetId: string;
  gid: string;
}> {
  const parsed = parseGoogleSheetUrl(sheetUrl);
  if (!parsed) {
    throw new Error(
      "Invalid Google Sheets URL. Expected https://docs.google.com/spreadsheets/d/<ID>/..."
    );
  }

  const exportUrl = `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/export?format=csv&gid=${encodeURIComponent(parsed.gid)}`;
  const res = await fetch(exportUrl, {
    redirect: "follow",
    headers: { "User-Agent": "AWS-SBG-LJIET-Importer/1.0" },
    cache: "no-store",
  });

  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  if (res.status === 401 || res.status === 403 || contentType.includes("text/html")) {
    throw new Error(
      "This Google Sheet is private (sign-in required). Either change Share access to 'Anyone with the link -> Viewer' to pull directly, OR paste the Auto-Sync Apps Script into Extensions -> Apps Script to push new form entries automatically while keeping the sheet private."
    );
  }

  if (!res.ok) {
    throw new Error(`Failed to fetch Google Sheet (HTTP ${res.status}).`);
  }

  const csvText = await res.text();
  if (!csvText.trim()) {
    throw new Error("Google Sheet tab is empty.");
  }

  return {
    csvText,
    spreadsheetId: parsed.spreadsheetId,
    gid: parsed.gid,
  };
}
