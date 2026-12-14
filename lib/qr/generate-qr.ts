import crypto from "crypto";
import QRCode from "qrcode";

/**
 * Generates a cryptographically secure, unpredictable, opaque 64-character hex token.
 * This token is the ONLY data encoded in the QR.
 */
export function generateQrToken(): string {
  // Uppercase hex enables compact QR Alphanumeric mode (larger modules, instant camera lock)
  return crypto.randomBytes(32).toString("hex").toUpperCase();
}

/**
 * Generates human-readable pass code (e.g. TCP26-8K4M7X)
 */
export function generatePassCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Omit ambiguous 0, O, 1, I
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `TCP26-${code}`;
}

/**
 * Renders QR code as high-res PNG Data URL with high contrast and proper quiet zone.
 * Strictly no glow or background interference.
 */
export async function renderQrCodeDataUrl(qrToken: string): Promise<string> {
  return await QRCode.toDataURL(qrToken, {
    errorCorrectionLevel: "H",
    margin: 2,
    scale: 8,
    color: {
      dark: "#000000",
      light: "#FFFFFF",
    },
  });
}

/**
 * Renders QR code as SVG string for crisp web display.
 */
export async function renderQrCodeSvg(qrToken: string): Promise<string> {
  return await QRCode.toString(qrToken, {
    type: "svg",
    errorCorrectionLevel: "H",
    margin: 2,
    color: {
      dark: "#000000",
      light: "#FFFFFF",
    },
  });
}
