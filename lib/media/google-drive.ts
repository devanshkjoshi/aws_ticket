export interface ResolvedMediaItem {
  key: string;
  label?: string;
  rawUrl: string;
  driveFileId: string | null;
  openUrl: string;
  thumbnailUrl: string;
  directImageUrl: string;
  previewEmbedUrl: string | null;
  isGoogleDrive: boolean;
}

const BARE_DRIVE_ID_RE = /^[a-zA-Z0-9_-]{25,60}$/;
const PHOTO_LABEL_HINT_RE = /(photo|screenshot|receipt|proof|image|upload|payment|slip|id\s*card|file)/i;

/**
 * Extracts a Google Drive file ID from common Drive sharing / Form response URLs:
 * - https://drive.google.com/open?id=FILE_ID
 * - https://drive.google.com/file/d/FILE_ID/view?usp=sharing
 * - https://drive.google.com/uc?id=FILE_ID
 * - https://drive.google.com/thumbnail?id=FILE_ID
 * - https://lh3.googleusercontent.com/d/FILE_ID
 * - Optional bare file ID when value comes from a File Upload form question
 */
export function extractGoogleDriveFileId(
  raw: string,
  allowBareId = false
): string | null {
  const value = String(raw || "").trim();
  if (!value) return null;

  if (allowBareId && BARE_DRIVE_ID_RE.test(value)) {
    return value;
  }

  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase();

    if (host.includes("drive.google.com") || host.includes("docs.google.com")) {
      const idParam = parsed.searchParams.get("id");
      if (idParam && BARE_DRIVE_ID_RE.test(idParam)) {
        return idParam;
      }
      const pathMatch = parsed.pathname.match(/\/(?:file\/)?d\/([a-zA-Z0-9_-]{20,60})/);
      if (pathMatch?.[1]) {
        return pathMatch[1];
      }
    }

    if (host.includes("googleusercontent.com")) {
      const gMatch = parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]{20,60})/);
      if (gMatch?.[1]) {
        return gMatch[1];
      }
    }
  } catch {
    // Fallback regex if malformed partial URL
    const qMatch = value.match(/[?&]id=([a-zA-Z0-9_-]{20,60})/);
    if (qMatch?.[1]) return qMatch[1];
    const dMatch = value.match(/drive\.google\.com\/(?:file\/)?d\/([a-zA-Z0-9_-]{20,60})/);
    if (dMatch?.[1]) return dMatch[1];
  }

  return null;
}

export function isLikelyMediaUrl(raw: string): boolean {
  const v = String(raw || "").trim();
  if (!v) return false;
  if (extractGoogleDriveFileId(v, false)) return true;
  if (/^data:image\//i.test(v)) return true;
  if (/^https?:\/\/.+\.(png|jpe?g|webp|gif|bmp|heic|avif)(\?.*)?$/i.test(v)) return true;
  if (/^https?:\/\/.+(cloudinary|supabase\.co\/storage|imgur|ibb\.co|postimg)/i.test(v)) return true;
  return false;
}

/**
 * Normalizes a raw string or array of URLs/IDs into renderable image + Drive preview URLs.
 */
export function parseMediaLinks(
  rawValue: string | string[] | null | undefined,
  options?: { label?: string; allowBareDriveId?: boolean }
): ResolvedMediaItem[] {
  if (!rawValue) return [];
  const rawList = Array.isArray(rawValue)
    ? rawValue.map((x) => String(x || "").trim())
    : String(rawValue)
        .split(/[\n,;]+/)
        .map((x) => x.trim());

  const results: ResolvedMediaItem[] = [];
  const seen = new Set<string>();

  for (const token of rawList) {
    if (!token || token === "—" || token === "-") continue;
    const driveId = extractGoogleDriveFileId(token, Boolean(options?.allowBareDriveId));

    if (driveId) {
      if (seen.has(driveId)) continue;
      seen.add(driveId);
      results.push({
        key: driveId,
        label: options?.label,
        rawUrl: token,
        driveFileId: driveId,
        openUrl: `https://drive.google.com/file/d/${driveId}/view`,
        thumbnailUrl: `https://drive.google.com/thumbnail?id=${driveId}&sz=w1200`,
        directImageUrl: `https://drive.google.com/uc?export=view&id=${driveId}`,
        previewEmbedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
        isGoogleDrive: true,
      });
      continue;
    }

    if (/^https?:\/\//i.test(token) && (isLikelyMediaUrl(token) || (options?.label && PHOTO_LABEL_HINT_RE.test(options.label)))) {
      if (seen.has(token)) continue;
      seen.add(token);
      results.push({
        key: token,
        label: options?.label,
        rawUrl: token,
        driveFileId: null,
        openUrl: token,
        thumbnailUrl: token,
        directImageUrl: token,
        previewEmbedUrl: null,
        isGoogleDrive: false,
      });
    }
  }

  return results;
}

/**
 * Collects all uploaded photo / receipt / Google Drive image links across
 * primary screenshot fields, payment records, and dynamic form questions.
 */
export function collectRegistrationMedia(
  reg: any,
  responses?: Array<{ question_label?: string; answer_value?: string }>
): ResolvedMediaItem[] {
  if (!reg) return [];
  const items: ResolvedMediaItem[] = [];
  const seenKeys = new Set<string>();

  const pushAll = (list: ResolvedMediaItem[]) => {
    for (const item of list) {
      if (!seenKeys.has(item.key)) {
        seenKeys.add(item.key);
        items.push(item);
      }
    }
  };

  const payment = Array.isArray(reg.payments) ? reg.payments[0] : reg.payments;
  pushAll(
    parseMediaLinks(reg.payment_screenshot_url, {
      label: "Payment Screenshot",
      allowBareDriveId: true,
    })
  );
  pushAll(
    parseMediaLinks(payment?.screenshot_url, {
      label: "Payment Receipt",
      allowBareDriveId: true,
    })
  );

  const scanEntry = (label: string, val: any) => {
    const str = Array.isArray(val) ? val.join(", ") : String(val || "").trim();
    if (!str) return;
    const isPhotoField = PHOTO_LABEL_HINT_RE.test(label);
    if (isPhotoField || /drive\.google\.com|googleusercontent\.com/i.test(str) || isLikelyMediaUrl(str)) {
      pushAll(parseMediaLinks(val, { label, allowBareDriveId: isPhotoField }));
    }
  };

  if (Array.isArray(responses)) {
    for (const r of responses) {
      scanEntry(r.question_label || "Attachment", r.answer_value);
    }
  }

  const rawMap = reg.raw_submission_json || reg.custom_answers_json;
  if (rawMap && typeof rawMap === "object" && !Array.isArray(rawMap)) {
    for (const [k, v] of Object.entries(rawMap)) {
      scanEntry(k, v);
    }
  }

  return items;
}
