export interface ScanSheetEntry {
  timestamp?: string;
  attendeeName: string;
  enrollmentId: string;
  department?: string;
  mobileNumber?: string;
  foodOption?: string;
  passCode: string;
  passType?: string;
  scannedBy?: string;
}

/**
 * Sends a scanned entry to the Google Sheet Webhook.
 * Handles timeouts and never throws an uncaught error.
 */
export async function recordScanInGoogleSheet(entry: ScanSheetEntry): Promise<boolean> {
  const webhookUrl = process.env.GOOGLE_SHEET_SCAN_WEBHOOK_URL?.trim();

  if (!webhookUrl || !webhookUrl.startsWith("http")) {
    return false;
  }

  try {
    const formattedTimestamp =
      entry.timestamp ||
      new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      }).format(new Date());

    const payload = {
      timestamp: formattedTimestamp,
      attendeeName: entry.attendeeName || "Unknown",
      enrollmentId: entry.enrollmentId || "N/A",
      department: entry.department || "-",
      mobileNumber: entry.mobileNumber || "-",
      foodOption: entry.foodOption || "Regular",
      passCode: entry.passCode || "-",
      passType: entry.passType || "Regular Pass",
      scannedBy: entry.scannedBy || "Gate Scanner",
    };

    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify(payload),
      redirect: "follow",
      // 4 second timeout so gate requests never hang
      signal: AbortSignal.timeout(4000),
    });

    return res.ok;
  } catch (err: any) {
    console.error("[GoogleSheetSync] Failed to append row to Google Sheet:", err?.message || err);
    return false;
  }
}

/**
 * Non-blocking fire-and-forget sync wrapper.
 * Invoking this function guarantees that the gate scanner response is not delayed.
 */
export function recordScanInGoogleSheetAsync(entry: ScanSheetEntry): void {
  // Fire and forget in the Node.js event loop
  Promise.resolve()
    .then(() => recordScanInGoogleSheet(entry))
    .catch((err) => {
      console.error("[GoogleSheetSync] Unhandled error during async sync:", err);
    });
}
