/**
 * Builds the opaque, non-URL QR payload encoded inside digital and PDF tickets.
 * Encodes only the cryptographic validation token (or fallback ticket code) so
 * external/generic QR scanners cannot read system URLs, endpoints, or attendee info.
 */
export function buildOpaqueQrPayload(qrToken?: string | null, passCode?: string): string {
  const raw = (qrToken || "").trim();
  if (!raw) {
    return (passCode || "").trim();
  }

  // Strip any legacy URL wrapper if present so URLs are never encoded into QR codes.
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    const wrapped = raw.split("/verify/")[1] || raw.split("/pass/")[1];
    if (wrapped) {
      const cleaned = wrapped.split("?")[0].split("#")[0].replace(/\/+$/, "").trim();
      try {
        return decodeURIComponent(cleaned);
      } catch {
        return cleaned;
      }
    }
  }

  return raw;
}
