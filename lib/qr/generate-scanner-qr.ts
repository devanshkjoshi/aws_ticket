import fs from "fs";
import path from "path";
import QRCode from "qrcode";
import sharp from "sharp";
import { measureTextWidthPx, renderTextPath } from "@/lib/pdf/text-to-path";

let cachedLogoDataUris: { full: string; emblem: string } | null = null;

async function getAwsLogoAssets(): Promise<{ full: string; emblem: string }> {
  if (cachedLogoDataUris) return cachedLogoDataUris;

  const logoPath = path.join(process.cwd(), "public", "assets", "ticket-aws-sbg-logo.png");
  if (!fs.existsSync(logoPath)) {
    cachedLogoDataUris = { full: "", emblem: "" };
    return cachedLogoDataUris;
  }

  const logoBuf = fs.readFileSync(logoPath);
  const full = `data:image/png;base64,${logoBuf.toString("base64")}`;

  // Crop left colorful grid emblem cleanly
  let emblem = "";
  try {
    const { data: rawData, info } = await sharp(logoBuf)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    let topY = info.height;
    let botY = 0;
    const sampleX = Math.min(180, Math.floor(info.width / 4));
    for (let y = 0; y < info.height; y++) {
      if (rawData[(y * info.width + sampleX) * 4 + 3] > 20) {
        if (y < topY) topY = y;
        if (y > botY) botY = y;
      }
    }
    const gridW = Math.min(358, info.width - 2);
    const gridH = Math.max(100, botY - topY + 1);
    const emblemBuf = await sharp(logoBuf)
      .extract({
        left: 1,
        top: Math.min(topY, info.height - gridH),
        width: gridW,
        height: Math.min(gridH, info.height - topY),
      })
      .resize(138, 138, { fit: "contain", background: { r: 15, g: 23, b: 42, alpha: 1 } })
      .png()
      .toBuffer();
    emblem = `data:image/png;base64,${emblemBuf.toString("base64")}`;
  } catch {
    emblem = "";
  }

  cachedLogoDataUris = { full, emblem };
  return cachedLogoDataUris;
}

/**
 * Generates a high-resolution (1200x1460) branded PNG QR card encoding the
 * volunteer quick-login URL with AWS SBG LJIET branding & center grid emblem.
 */
export async function generateBrandedScannerQrPng(params: {
  quickLoginUrl: string;
  usernameLabel?: string;
}): Promise<Buffer> {
  const { quickLoginUrl, usernameLabel = "Gate Scanner" } = params;
  const { full: fullLogoB64, emblem: emblemB64 } = await getAwsLogoAssets();

  const qrSvg = await QRCode.toString(quickLoginUrl, {
    type: "svg",
    errorCorrectionLevel: "H",
    margin: 2,
    color: { dark: "#0F172A", light: "#FFFFFF" },
  });
  const innerQrMatch = qrSvg.match(/<svg[^>]*viewBox="([^"]+)"[^>]*>([\s\S]*?)<\/svg>/i);
  const qrVb = innerQrMatch ? innerQrMatch[1] : "0 0 49 49";
  const qrInner = innerQrMatch ? innerQrMatch[2] : "";

  const W = 1200;
  const H = 1460;
  const cardX = 60;
  const cardY = 60;
  const cardW = 1080;
  const cardH = 1340;
  const headerH = 260;

  const titleText = "SCAN TO SIGN IN & OPEN GATE SCANNER";
  const titleW = measureTextWidthPx(titleText, 27, "space-grotesk-bold", 1.2);
  const label1 = renderTextPath({
    text: titleText,
    x: (W - titleW) / 2,
    y: 1272,
    fontSize: 27,
    fontType: "space-grotesk-bold",
    fill: "#0F172A",
    letterSpacing: 1.2,
  });

  const subText = `Volunteer Account: ${usernameLabel} (1-Tap Login)`;
  const subW = measureTextWidthPx(subText, 22, "dm-sans-regular", 0.2);
  const label2 = renderTextPath({
    text: subText,
    x: (W - subW) / 2,
    y: 1326,
    fontSize: 22,
    fontType: "dm-sans-regular",
    fill: "#475569",
    letterSpacing: 0.2,
  });

  const qrSize = 820;
  const qrX = (W - qrSize) / 2;
  const qrY = 385;

  const badgeSize = 186;
  const badgeX = qrX + (qrSize - badgeSize) / 2;
  const badgeY = qrY + (qrSize - badgeSize) / 2;

  const headerLogoMarkup = fullLogoB64
    ? `<image href="${fullLogoB64}" x="${(W - 460) / 2}" y="${cardY + 34}" width="460" height="186" preserveAspectRatio="xMidYMid meet" />`
    : "";

  const centerBadgeMarkup = emblemB64
    ? `<rect x="${badgeX - 10}" y="${badgeY - 10}" width="${badgeSize + 20}" height="${badgeSize + 20}" rx="34" fill="#FFFFFF" />
       <rect x="${badgeX}" y="${badgeY}" width="${badgeSize}" height="${badgeSize}" rx="26" fill="#0F172A" />
       <rect x="${badgeX}" y="${badgeY}" width="${badgeSize}" height="${badgeSize}" rx="26" fill="none" stroke="#FF9900" stroke-width="4" />
       <image href="${emblemB64}" x="${badgeX + 24}" y="${badgeY + 24}" width="138" height="138" clip-path="url(#emblemClip)" />`
    : "";

  const finalSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <clipPath id="cardClip">
        <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="36" />
      </clipPath>
      <clipPath id="emblemClip">
        <rect x="${badgeX + 24}" y="${badgeY + 24}" width="138" height="138" rx="18" />
      </clipPath>
    </defs>
    <rect width="${W}" height="${H}" fill="#EFF3F8" />
    <rect x="${cardX + 4}" y="${cardY + 14}" width="${cardW}" height="${cardH}" rx="36" fill="#0F172A" fill-opacity="0.08" />
    <g clip-path="url(#cardClip)">
      <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" fill="#FFFFFF" />
      <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${headerH}" fill="#0F172A" />
      <rect x="${cardX}" y="${cardY + headerH - 8}" width="${cardW}" height="8" fill="#FF9900" />
      ${headerLogoMarkup}
      <rect x="${qrX - 18}" y="${qrY - 18}" width="${qrSize + 36}" height="${qrSize + 36}" rx="28" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="3" />
      <svg x="${qrX}" y="${qrY}" width="${qrSize}" height="${qrSize}" viewBox="${qrVb}">
        ${qrInner}
      </svg>
      ${centerBadgeMarkup}
      ${label1}
      ${label2}
    </g>
    <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="36" fill="none" stroke="#CBD5E1" stroke-width="2" />
  </svg>`;

  return await sharp(Buffer.from(finalSvg)).png({ quality: 100 }).toBuffer();
}
