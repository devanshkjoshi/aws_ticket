import fs from "fs";
import path from "path";
import QRCode from "qrcode";
import { buildOpaqueQrPayload } from "@/lib/qr/payload";
import { fitTextFontSize, renderTextPath } from "./text-to-path";
import { BOARDING_PASS_WAVES } from "./boarding-pass-waves";
import type { TaxLineItem } from "@/lib/pricing";

export interface CodedPassData {
  passCode: string;
  registrationCode?: string;
  qrToken?: string;
  verifyBaseUrl?: string;
  attendeeName: string;
  enrollmentId: string;
  passTypeName?: string;
  eventTitle?: string;
  eventSubtitle?: string;
  eventCategory?: string;
  department?: string;
  mobileNumber?: string;
  foodOption?: string;
  selectedTrack?: string;
  eventDate?: string;
  eventTime?: string;
  venueName?: string;
  venueLocation?: string;
  eventDateDay?: string;
  eventDateMonthYear?: string;
  eventCity?: string;
  baseAmount?: number;
  discountAmount?: number;
  couponCode?: string | null;
  convenienceFee?: number;
  taxAmount?: number;
  taxBreakdown?: TaxLineItem[];
  paidAmount?: number;
  paymentStatus?: string;
  paymentDate?: string;
  txnId?: string;
  ticketDesign?: {
    accentColor?: string;
    secondaryColor?: string;
    organizerBranding?: string;
    bannerSubtitle?: string;
    footerNote?: string;
  } | null;
}

function loadAssetDataUri(filename: string): string {
  try {
    const filePath = path.join(process.cwd(), "public", "assets", filename);
    if (fs.existsSync(filePath)) {
      return `data:image/png;base64,${fs.readFileSync(filePath).toString("base64")}`;
    }
  } catch {}
  return "";
}

const AWS_SBG_LOGO_DATA_URI = loadAssetDataUri("ticket-aws-sbg-logo.png");
const LJIET_LOGO_DATA_URI = loadAssetDataUri("ticket-ljiet-logo.png");

function splitEventTitleAndSubtitle(
  title: string,
  explicitSubtitle?: string,
  fallbackSubtitle?: string
): { mainTitle: string; subtitle: string } {
  const cleanTitle = (title || "Cloud Ignite").trim();
  const cleanExplicit = (explicitSubtitle || "").trim();
  if (cleanExplicit && cleanExplicit.toLowerCase() !== cleanTitle.toLowerCase()) {
    return { mainTitle: cleanTitle, subtitle: cleanExplicit };
  }

  const separators = [" — ", " – ", " | ", ": "];
  for (const sep of separators) {
    const idx = cleanTitle.indexOf(sep);
    if (idx > 0 && idx < cleanTitle.length - sep.length) {
      return {
        mainTitle: cleanTitle.slice(0, idx).trim(),
        subtitle: cleanTitle.slice(idx + sep.length).trim(),
      };
    }
  }

  return {
    mainTitle: cleanTitle,
    subtitle: (fallbackSubtitle || "AWS Student Builder Group · LJIET").trim(),
  };
}

function formatBoardingPassDate(rawDate?: string): string {
  const raw = (rawDate || "").trim();
  if (!raw) return "Sun, 20 Dec 2026";
  if (/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun),/i.test(raw)) return raw;

  let parsed: Date | null = null;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    parsed = new Date(`${raw.slice(0, 10)}T00:00:00+05:30`);
  } else {
    const attempt = new Date(raw);
    if (!Number.isNaN(attempt.getTime())) {
      parsed = attempt;
    }
  }

  if (parsed && !Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    });
  }

  return raw;
}

function formatBoardingPassTime(rawTime?: string): string {
  const raw = (rawTime || "9:00 AM Onwards").trim();
  if (!raw) return "9:00 AM IST onwards";
  if (/\bIST\b/i.test(raw)) return raw;
  if (/onwards/i.test(raw)) {
    return raw.replace(/\s*onwards/i, " IST onwards");
  }
  return `${raw} IST`;
}

function buildQrSvgPath(qrPayload: string, boxX: number, boxY: number, boxSize: number): string {
  const qr = QRCode.create(qrPayload, { errorCorrectionLevel: "M" });
  const count = qr.modules.size;
  const padding = 19; // Matches ~19.1px quiet zone in the PDF stub
  const innerSize = boxSize - padding * 2;
  const moduleSize = innerSize / count;

  let pathData = "";
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.modules.get(r, c)) {
        const x = (boxX + padding + c * moduleSize).toFixed(3);
        const y = (boxY + padding + r * moduleSize).toFixed(3);
        const s = (moduleSize + 0.04).toFixed(3); // tiny subpixel overlap eliminates hairlines
        pathData += `M${x},${y}h${s}v${s}h-${s}z`;
      }
    }
  }
  return pathData;
}

/**
 * Generates the horizontal AWS SBG LJIET Boarding Pass SVG matching
 * Cloud-Ignite-Boarding-Pass.pdf (exact colors, geometry, waves, logos & DM Sans/DM Mono/Space Grotesk fonts,
 * without the design-preview top banner).
 */
export async function generateCodedPassSvg(data: CodedPassData): Promise<string> {
  const {
    passCode = "AWS26-PASS01",
    registrationCode,
    qrToken,
    attendeeName = "Attendee",
    enrollmentId = "",
    passTypeName = "Builder Pass",
    eventTitle = "Cloud Ignite — AWS Architecture Summit",
    eventSubtitle,
    eventCategory = "AWS Student Builder Group",
    eventDate = "2026-12-20",
    eventTime = "9:00 AM Onwards",
    venueName = "LJIET Auditorium",
    venueLocation = "Ahmedabad",
    paidAmount,
    baseAmount,
    discountAmount = 0,
    convenienceFee = 0,
    taxAmount = 0,
    paymentStatus = "Verified",
    ticketDesign,
  } = data;

  const { mainTitle, subtitle } = splitEventTitleAndSubtitle(
    eventTitle,
    eventSubtitle,
    ticketDesign?.bannerSubtitle || eventCategory
  );

  const cityHeader =
    (venueLocation || "Ahmedabad").split(",")[0].trim().toUpperCase() || "AHMEDABAD";
  const venueSubline =
    (venueLocation || "Ahmedabad").includes(",")
      ? venueLocation.trim()
      : `${(venueLocation || "Ahmedabad").trim()}, India`;

  const displayDate = formatBoardingPassDate(eventDate);
  const displayTime = formatBoardingPassTime(eventTime);

  const resolvedPaid =
    paidAmount !== undefined
      ? Number(paidAmount)
      : baseAmount !== undefined
        ? Math.max(0, Number(baseAmount) - Number(discountAmount) + Number(convenienceFee) + Number(taxAmount))
        : undefined;

  const badgeLabel =
    resolvedPaid === 0 && !/verified/i.test(paymentStatus || "")
      ? "Registration confirmed"
      : "Payment verified";

  const stubTierLabel = (passTypeName || "Builder Pass").toUpperCase();
  const displayTicketId = passCode;
  const displayRegId = (registrationCode || enrollmentId || "").trim();

  // Encode ONLY the opaque validation token (never a URL/link) for in-system gate scanner
  const qrPayload = buildOpaqueQrPayload(qrToken, passCode);
  const qrPathData = buildQrSvgPath(qrPayload, 639.5, 64.5, 177);

  // Canvas & card geometry (exact 840x358 card with balanced 42x46 outer margin)
  const canvasW = 924;
  const canvasH = 450;
  const cardX = 42;
  const cardY = 46;
  const cardW = 840;
  const cardH = 358;

  // Dynamic fit sizing so longer event titles / names / tiers never overflow
  const titleFontSize = fitTextFontSize(mainTitle, 552, 70, "dm-sans-bold", -3.2, 34);
  const titleLetterSpacing = Number((-3.6 * (titleFontSize / 70)).toFixed(2));
  const subtitleFontSize = fitTextFontSize(subtitle, 545, 24, "dm-sans-bold", -0.8, 15);
  const subtitleLetterSpacing = Number((-0.9 * (subtitleFontSize / 24)).toFixed(2));

  const dateFontSize = fitTextFontSize(displayDate, 260, 22, "dm-sans-bold", -0.6, 15);
  const timeFontSize = fitTextFontSize(displayTime, 260, 17.2, "dm-sans-regular", -0.18, 12.5);
  const venueFontSize = fitTextFontSize(venueName, 272, 22, "dm-sans-bold", -0.6, 15);
  const venueSubFontSize = fitTextFontSize(venueSubline, 272, 17.2, "dm-sans-regular", -0.18, 12.5);

  const attendeeFontSize = fitTextFontSize(attendeeName, 258, 20, "dm-sans-bold", -0.5, 13.5);
  const tierFontSize = fitTextFontSize(stubTierLabel, 196, 21, "space-grotesk-bold", 0.65, 13);
  const ticketIdFontSize = fitTextFontSize(displayTicketId, 196, 18.7, "dm-mono", 0.3, 12.5);
  const regIdFontSize = displayRegId
    ? fitTextFontSize(displayRegId, 196, 13.6, "dm-mono", 1.0, 10)
    : 13.6;

  // Multi-ring soft navy shadow matching the 16-ring shadow in Cloud-Ignite-Boarding-Pass.pdf
  const shadowLayers = Array.from({ length: 14 }, (_, idx) => {
    const t = idx / 13;
    const expandX = 10 * (1 - t);
    const topExpand = 2.8 * (1 - t);
    const botExpand = 16.5 * (1 - t);
    const x = (-expandX).toFixed(2);
    const y = (-topExpand).toFixed(2);
    const w = (cardW + expandX * 2).toFixed(2);
    const h = (cardH + topExpand + botExpand).toFixed(2);
    const rx = (16 + expandX * 0.85).toFixed(2);
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="#1E2E4D" fill-opacity="0.017" />`;
  }).join("");

  const wavesMarkup = BOARDING_PASS_WAVES.map(
    (w) => `<path d="${w.d}" fill="none" stroke="${w.c}" stroke-width="0.89" />`
  ).join("");

  return `
  <svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}" viewBox="0 0 ${canvasW} ${canvasH}">
    <defs>
      <clipPath id="bp-card-clip">
        <rect x="0" y="0" width="${cardW}" height="${cardH}" rx="16" ry="16" />
      </clipPath>
      <clipPath id="bp-wave-clip">
        <rect x="376" y="63" width="240" height="136" />
      </clipPath>
    </defs>

    <!-- Page Background (#E7EBF1) -->
    <rect x="0" y="0" width="${canvasW}" height="${canvasH}" fill="#E7EBF1" />

    <g transform="translate(${cardX}, ${cardY})">
      <!-- Soft Card Drop Shadow -->
      ${shadowLayers}

      <!-- Main Rounded Boarding Pass Card -->
      <g clip-path="url(#bp-card-clip)">
        <!-- Left Main White Panel -->
        <rect x="0" y="0" width="616" height="${cardH}" fill="#FFFFFF" />

        <!-- Top Dark Navy Header Bar -->
        <rect x="0" y="0" width="616" height="63" fill="#0E2037" />

        <!-- Right Amber Stub Panel -->
        <rect x="616" y="0" width="224" height="${cardH}" fill="#FFA51B" />

        <!-- Header Left Logos: AWS Student Builder Group + Divider + LJIET Crest -->
        ${
          AWS_SBG_LOGO_DATA_URI
            ? `<image href="${AWS_SBG_LOGO_DATA_URI}" x="22.5" y="7.7" width="118.1" height="47.6" preserveAspectRatio="xMidYMid meet" />`
            : ""
        }
        <line x1="156.1" y1="12.2" x2="156.1" y2="50.6" stroke="#415A78" stroke-width="1.15" />
        ${
          LJIET_LOGO_DATA_URI
            ? `<image href="${LJIET_LOGO_DATA_URI}" x="171.5" y="8.4" width="46.2" height="46.2" preserveAspectRatio="xMidYMid meet" />`
            : ""
        }

        <!-- Header Right City -->
        ${renderTextPath({
          text: cityHeader,
          x: 586,
          y: 37,
          fontSize: 13,
          fontType: "dm-mono",
          align: "right",
          letterSpacing: 1.6,
          fill: "#E1EAF5",
        })}

        <!-- Subtle Blue Contour Waves Behind Event Title -->
        <g clip-path="url(#bp-wave-clip)">
          ${wavesMarkup}
        </g>

        <!-- Event Title & Subtitle -->
        ${renderTextPath({
          text: mainTitle,
          x: 29,
          y: 137,
          fontSize: titleFontSize,
          fontType: "dm-sans-bold",
          align: "left",
          letterSpacing: titleLetterSpacing,
          fill: "#0E2037",
        })}
        ${renderTextPath({
          text: subtitle,
          x: 33,
          y: 177,
          fontSize: subtitleFontSize,
          fontType: "dm-sans-bold",
          align: "left",
          letterSpacing: subtitleLetterSpacing,
          fill: "#0E2037",
        })}

        <!-- Horizontal Rule 1 -->
        <line x1="32" y1="200" x2="584" y2="200" stroke="#CBD5E1" stroke-width="1" />

        <!-- Column 1: DATE & TIME -->
        ${renderTextPath({
          text: "DATE & TIME",
          x: 33,
          y: 226,
          fontSize: 12.3,
          fontType: "dm-mono",
          align: "left",
          letterSpacing: 1.45,
          fill: "#465771",
        })}
        ${renderTextPath({
          text: displayDate,
          x: 33,
          y: 253,
          fontSize: dateFontSize,
          fontType: "dm-sans-bold",
          align: "left",
          letterSpacing: -0.65,
          fill: "#0E2037",
        })}
        ${renderTextPath({
          text: displayTime,
          x: 33,
          y: 277,
          fontSize: timeFontSize,
          fontType: "dm-sans-regular",
          align: "left",
          letterSpacing: -0.18,
          fill: "#465771",
        })}

        <!-- Column 2: VENUE -->
        ${renderTextPath({
          text: "VENUE",
          x: 309,
          y: 226,
          fontSize: 12.3,
          fontType: "dm-mono",
          align: "left",
          letterSpacing: 1.45,
          fill: "#465771",
        })}
        ${renderTextPath({
          text: venueName,
          x: 309,
          y: 253,
          fontSize: venueFontSize,
          fontType: "dm-sans-bold",
          align: "left",
          letterSpacing: -0.65,
          fill: "#0E2037",
        })}
        ${renderTextPath({
          text: venueSubline,
          x: 309,
          y: 277,
          fontSize: venueSubFontSize,
          fontType: "dm-sans-regular",
          align: "left",
          letterSpacing: -0.18,
          fill: "#465771",
        })}

        <!-- Horizontal Rule 2 -->
        <line x1="32" y1="295" x2="584" y2="295" stroke="#CBD5E1" stroke-width="1" />

        <!-- Attendee & Verified Status -->
        ${renderTextPath({
          text: "ATTENDEE",
          x: 33,
          y: 330,
          fontSize: 12.5,
          fontType: "dm-mono",
          align: "left",
          letterSpacing: 1.3,
          fill: "#465771",
        })}
        ${renderTextPath({
          text: attendeeName,
          x: 128,
          y: 332,
          fontSize: attendeeFontSize,
          fontType: "dm-sans-bold",
          align: "left",
          letterSpacing: -0.54,
          fill: "#0E2037",
        })}

        <!-- Verified Check Icon & Label -->
        <circle cx="411" cy="325" r="8.5" fill="#00705B" />
        <path d="M407.09,325 L409.98,327.72 L414.995,322.28" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
        ${renderTextPath({
          text: badgeLabel,
          x: 428,
          y: 331,
          fontSize: 16.7,
          fontType: "dm-sans-bold",
          align: "left",
          letterSpacing: -0.3,
          fill: "#006651",
        })}

        <!-- Vertical Perforated Dashed Line -->
        <line x1="616" y1="16" x2="616" y2="342" stroke="#0E2037" stroke-width="1.25" stroke-dasharray="5 5" />

        <!-- Right Stub: Pass Category -->
        ${renderTextPath({
          text: stubTierLabel,
          x: 728,
          y: 43,
          fontSize: tierFontSize,
          fontType: "space-grotesk-bold",
          align: "center",
          letterSpacing: 0.65,
          fill: "#0E2037",
        })}

        <!-- Right Stub: White QR Box + Vector QR Modules -->
        <rect x="639.5" y="64.5" width="177" height="177" rx="8" fill="#FFFFFF" />
        <path d="${qrPathData}" fill="#0E2037" />

        <!-- Right Stub: Footer Instructions & IDs -->
        ${renderTextPath({
          text: "Show at entry",
          x: 728,
          y: 265,
          fontSize: 17,
          fontType: "dm-sans-bold",
          align: "center",
          letterSpacing: -0.36,
          fill: "#0E2037",
        })}
        <line x1="640" y1="281" x2="816" y2="281" stroke="#0E2037" stroke-width="0.7" />
        ${renderTextPath({
          text: displayTicketId,
          x: 728,
          y: 310,
          fontSize: ticketIdFontSize,
          fontType: "dm-mono",
          align: "center",
          letterSpacing: 0.3,
          fill: "#0E2037",
        })}
        ${
          displayRegId
            ? renderTextPath({
                text: displayRegId,
                x: 728,
                y: 333,
                fontSize: regIdFontSize,
                fontType: "dm-mono",
                align: "center",
                letterSpacing: 1.0,
                fill: "#0E2037",
              })
            : ""
        }
      </g>

      <!-- Perforated Semi-Circle Cutouts -->
      <circle cx="616" cy="0" r="14" fill="#E7EBF1" />
      <circle cx="616" cy="${cardH}" r="14" fill="#E7EBF1" />
    </g>
  </svg>
  `.trim();
}
