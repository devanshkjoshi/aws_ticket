import crypto from "crypto";

/**
 * Timing-safe string comparison to prevent timing side-channel attacks on webhook tokens.
 */
export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies either a shared Bearer/header secret OR an HMAC-SHA256 signature (`x-webhook-signature`).
 */
export function verifyWebhookAuth(params: {
  rawBody: string;
  providedSecret?: string | null;
  providedSignature?: string | null;
  expectedSecret: string;
}): boolean {
  const { rawBody, providedSecret, providedSignature, expectedSecret } = params;
  if (!expectedSecret) return false;

  if (providedSecret) {
    const cleanProvided = providedSecret.replace(/^Bearer\s+/i, "").trim();
    if (timingSafeEqualStr(cleanProvided, expectedSecret)) {
      return true;
    }
  }

  if (providedSignature) {
    const cleanSig = providedSignature.replace(/^sha256=/i, "").trim();
    const expectedHmac = crypto
      .createHmac("sha256", expectedSecret)
      .update(rawBody, "utf8")
      .digest("hex");
    if (timingSafeEqualStr(cleanSig.toLowerCase(), expectedHmac.toLowerCase())) {
      return true;
    }
  }

  return false;
}

export function generateWebhookSecret(): string {
  return `whsec_${crypto.randomBytes(24).toString("hex")}`;
}
