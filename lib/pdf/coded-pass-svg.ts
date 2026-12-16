import fs from "fs";
import path from "path";
import QRCode from "qrcode";
import { buildOpaqueQrPayload } from "@/lib/qr/payload";
import {
  fitTextFontSize,
  measureTextWidthPx,
  renderTextPath,
  wrapTextByWidth,
  type FontType,
} from "./text-to-path";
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
  eventSubheading?: string;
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
    eventSubheading?: string;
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

function formatAttendeeName(rawName?: string): string {
  const clean = (rawName || "Attendee").trim().replace(/\s+/g, " ");
  if (!clean) return "Attendee";
  return clean
    .split(" ")
    .map((part) =>
      part
        .split("-")
        .map((seg) => (seg ? seg.charAt(0).toUpperCase() + seg.slice(1).toLowerCase() : ""))
        .join("-")
    )
    .join(" ");
}

// Event title on pass is always kept identical to the event's title (no splitting).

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

/**
 * Fits text into at most `maxLines` lines by choosing the largest fontSize in `sizes`
 * where all lines fit inside `maxWidth`. Falls back to the smallest size if needed.
 */
function fitWrappedBlock(params: {
  text: string;
  maxWidth: number;
  maxLines: number;
  sizes: number[];
  fontType: FontType;
  letterSpacingRatio: number; // letterSpacing = fontSize * ratio
}): { lines: string[]; fontSize: number; letterSpacing: number } {
  const { text, maxWidth, maxLines, sizes, fontType, letterSpacingRatio } = params;
  const clean = (text || "").trim();
  if (!clean) {
    const fs0 = sizes[0];
    return { lines: [], fontSize: fs0, letterSpacing: Number((fs0 * letterSpacingRatio).toFixed(2)) };
  }

  for (const fs of sizes) {
    const ls = Number((fs * letterSpacingRatio).toFixed(2));
    const lines = wrapTextByWidth(clean, maxWidth, fs, fontType, ls);
    if (lines.length <= maxLines) {
      return { lines, fontSize: fs, letterSpacing: ls };
    }
  }

  const smallest = sizes[sizes.length - 1];
  const ls = Number((smallest * letterSpacingRatio).toFixed(2));
  const lines = wrapTextByWidth(clean, maxWidth, smallest, fontType, ls);
  return { lines, fontSize: smallest, letterSpacing: ls };
}

function buildQrSvgPath(qrPayload: string, boxX: number, boxY: number, boxSize: number): string {
  const qr = QRCode.create(qrPayload, { errorCorrectionLevel: "M" });
  const count = qr.modules.size;
  const padding = 19;
  const innerSize = boxSize - padding * 2;
  const moduleSize = innerSize / count;

  let pathData = "";
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.modules.get(r, c)) {
        const x = (boxX + padding + c * moduleSize).toFixed(3);
        const y = (boxY + padding + r * moduleSize).toFixed(3);
        const s = (moduleSize + 0.04).toFixed(3);
        pathData += `M${x},${y}h${s}v${s}h-${s}z`;
      }
    }
  }
  return pathData;
}

/**
 * Generates the horizontal AWS SBG LJIET Boarding Pass SVG matching
 * Cloud-Ignite-Boarding-Pass.pdf (exact colors, waves, logos & DM Sans/DM Mono/Space Grotesk fonts,
 * without the design-preview top banner), with clean word-wrapping for long event names & full addresses.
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
    eventSubheading,
    eventSubtitle,
    eventCategory = "AWS Student Builder Group",
    eventDate = "2026-12-20",
    eventTime = "9:00 AM Onwards",
    venueName = "LJIET Auditorium",
    venueLocation = "",
    eventCity,
    paidAmount,
    baseAmount,
    discountAmount = 0,
    convenienceFee = 0,
    taxAmount = 0,
    paymentStatus = "Verified",
    ticketDesign,
  } = data;

  const formattedAttendeeName = formatAttendeeName(attendeeName);
  // 1. Event name on pass is strictly the exact event title
  const mainTitle = (eventTitle || "AWS Event").trim();
  // 2. Lighter Event Name Sub-Heading right below Event Name
  const resolvedSubheading = (eventSubheading || ticketDesign?.eventSubheading || "").trim();
  // 3. Multi-line Event Subtitle below Sub-Heading
  const subtitle = (eventSubtitle || "").trim();

  // Header city is always AHMEDABAD unless explicitly overridden via eventCity
  const cityHeader = (eventCity || "AHMEDABAD").trim().toUpperCase();

  // Only show exact text entered in event "Location / City" — no extra ", India" or fallback city
  const venueSubline = (venueLocation || "").trim();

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

  // Canvas & card geometry
  const canvasW = 924;
  const canvasH = 450;
  const cardX = 42;
  const cardY = 46;
  const cardW = 840;
  const cardH = 358;

  // -------------------------------------------------------------------------
  // 1. HEADER HERO ZONE (y = 63..200):
  //    Line 1: Event Name (1 line, exact event title)
  //    Line 2 (optional): Event Name Sub-Heading (lighter regular weight & color)
  //    Line 3+ (optional): Multi-line Event Subtitle
  // -------------------------------------------------------------------------
  const titleMaxW = 554;
  const explicitSubtitleCount = /[\r\n]/.test(subtitle)
    ? subtitle
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean).length
    : subtitle
      ? 1
      : 0;

  // Always fit event name onto 1 clean line with balanced max size (35px)
  const rawTitleFs = fitTextFontSize(mainTitle, titleMaxW, 35, "dm-sans-bold", -1.05, 20);
  const titleLetterSpacing = Number((-0.03 * rawTitleFs).toFixed(2));
  const finalTitleFs = fitTextFontSize(
    mainTitle,
    titleMaxW,
    rawTitleFs,
    "dm-sans-bold",
    titleLetterSpacing,
    18
  );
  const titleBlock = {
    lines: [mainTitle],
    fontSize: finalTitleFs,
    letterSpacing: Number((-0.03 * finalTitleFs).toFixed(2)),
  };

  // Optional lighter Event Name Sub-Heading right under Event Name
  const subheadingBlock = resolvedSubheading
    ? fitWrappedBlock({
        text: resolvedSubheading,
        maxWidth: 550,
        maxLines: 2,
        sizes: [15.5, 14, 12.8, 11.8],
        fontType: "dm-sans-regular",
        letterSpacingRatio: -0.012,
      })
    : { lines: [], fontSize: 15, letterSpacing: -0.18 };

  const targetSubMaxLines = Math.min(4, Math.max(2, explicitSubtitleCount));
  const subtitleBlock = subtitle
    ? fitWrappedBlock({
        text: subtitle,
        maxWidth: 550,
        maxLines: targetSubMaxLines,
        sizes:
          explicitSubtitleCount >= 3 || (resolvedSubheading && explicitSubtitleCount >= 2)
            ? [14.5, 13.5, 12.5, 11.5]
            : [18, 16.5, 15, 13.5, 12],
        fontType: "dm-sans-bold",
        letterSpacingRatio: -0.02,
      })
    : { lines: [], fontSize: 16, letterSpacing: -0.32 };

  const subhCount = subheadingBlock.lines.length;
  const subCount = subtitleBlock.lines.length;
  const totalHeroSubLines = subhCount + subCount;

  const titleStartY =
    totalHeroSubLines >= 4 ? 98 : totalHeroSubLines === 3 ? 104 : totalHeroSubLines === 2 ? 112 : 122;

  const subheadingStartY =
    titleStartY + Math.round(subheadingBlock.fontSize * 0.72) + Math.max(8, Math.round(titleBlock.fontSize * 0.16));
  const subheadingLineGap = subheadingBlock.fontSize + 3;
  const afterSubheadingY =
    subhCount > 0
      ? subheadingStartY + (subhCount - 1) * subheadingLineGap
      : titleStartY + Math.round(titleBlock.fontSize * 0.25);

  const subtitleStartY = afterSubheadingY + (subhCount > 0 ? (totalHeroSubLines >= 4 ? 27 : 30) : 22);
  const subtitleLineGap = subtitleBlock.fontSize + (totalHeroSubLines >= 3 ? 3.5 : 4.5);

  const lastHeroBaselineY =
    subCount > 0
      ? subtitleStartY + (subCount - 1) * subtitleLineGap
      : subhCount > 0
        ? afterSubheadingY
        : titleStartY;

  const rule1Y = Math.max(198, lastHeroBaselineY + 16);

  // -------------------------------------------------------------------------
  // 2. LOGISTICS ZONE (rule1Y .. rule2Y): Smaller Date/Time & multi-line Venue
  // -------------------------------------------------------------------------
  const venueMaxW = 275; // x = 309 .. 584
  const dateMaxW = 260;  // x = 33 .. 293

  const explicitVenueLines = /[\r\n]/.test(venueName)
    ? venueName
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean).length
    : 1;

  const venueNameBlock = fitWrappedBlock({
    text: venueName,
    maxWidth: venueMaxW,
    maxLines: Math.min(3, Math.max(2, explicitVenueLines)),
    sizes: explicitVenueLines >= 3 ? [15, 13.8, 12.8, 12] : [17, 15.2, 14, 13],
    fontType: "dm-sans-bold",
    letterSpacingRatio: -0.024,
  });

  const venueNameSingle = venueNameBlock.lines.length <= 1;
  const addressBlock = fitWrappedBlock({
    text: venueSubline,
    maxWidth: venueMaxW,
    maxLines: venueNameSingle ? 3 : 2,
    sizes: venueNameSingle ? [13.8, 12.8, 11.8] : [12.8, 11.8, 11],
    fontType: "dm-sans-regular",
    letterSpacingRatio: -0.01,
  });

  const dateBlock = fitWrappedBlock({
    text: displayDate,
    maxWidth: dateMaxW,
    maxLines: 1,
    sizes: [17, 15.5, 14],
    fontType: "dm-sans-bold",
    letterSpacingRatio: -0.024,
  });

  const timeBlock = fitWrappedBlock({
    text: displayTime,
    maxWidth: dateMaxW,
    maxLines: 2,
    sizes: [13.8, 12.8, 11.8],
    fontType: "dm-sans-regular",
    letterSpacingRatio: -0.01,
  });

  const isDenseLogistics = !venueNameSingle && addressBlock.lines.length >= 2;
  const metaLabelY = rule1Y + (isDenseLogistics ? 18 : 22);
  const valueStartY = metaLabelY + (isDenseLogistics ? 20 : 22);
  const venueNameLineGap = venueNameBlock.fontSize + 3;
  const lastVenueNameY = valueStartY + (Math.max(1, venueNameBlock.lines.length) - 1) * venueNameLineGap;
  const addressStartY = lastVenueNameY + (isDenseLogistics ? 17 : 20);
  const addressLineGap = addressBlock.fontSize + 4;
  const lastAddressY =
    addressBlock.lines.length > 0
      ? addressStartY + (addressBlock.lines.length - 1) * addressLineGap
      : lastVenueNameY;

  const timeStartY = valueStartY + 20;
  const timeLineGap = timeBlock.fontSize + 4;
  const lastTimeY = timeStartY + Math.max(0, timeBlock.lines.length - 1) * timeLineGap;

  const rule2Y = Math.min(306, Math.max(295, Math.max(lastAddressY, lastTimeY) + 14));

  const attendeeBaselineY = Math.min(334, rule2Y + 32);
  const attendeeNameBaselineY = attendeeBaselineY + 1;
  const badgeCircleCy = attendeeBaselineY - 5;
  const badgeTextBaselineY = attendeeBaselineY + 1;

  // -------------------------------------------------------------------------
  // 3. ATTENDEE + RIGHT STUB SIZES
  // -------------------------------------------------------------------------
  const attendeeFontSize = fitTextFontSize(
    formattedAttendeeName,
    258,
    20,
    "dm-sans-bold",
    -0.5,
    13.5
  );
  const tierFontSize = fitTextFontSize(stubTierLabel, 196, 21, "space-grotesk-bold", 0.65, 13);
  const ticketIdFontSize = fitTextFontSize(displayTicketId, 196, 18.7, "dm-mono", 0.3, 12.5);
  const regIdFontSize = displayRegId
    ? fitTextFontSize(displayRegId, 196, 13.6, "dm-mono", 1.0, 10)
    : 13.6;

  // Soft drop shadow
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

  const renderLines = (
    lines: string[],
    opts: {
      x: number;
      startY: number;
      lineGap: number;
      fontSize: number;
      fontType: FontType;
      letterSpacing: number;
      fill: string;
    }
  ) =>
    lines
      .map((line, i) =>
        renderTextPath({
          text: line,
          x: opts.x,
          y: opts.startY + i * opts.lineGap,
          fontSize: opts.fontSize,
          fontType: opts.fontType,
          align: "left",
          letterSpacing: opts.letterSpacing,
          fill: opts.fill,
        })
      )
      .join("");

  const checkOffset = badgeCircleCy - 325;
  const checkPath = `M407.09,${(325 + checkOffset).toFixed(2)} L409.98,${(327.72 + checkOffset).toFixed(2)} L414.995,${(322.28 + checkOffset).toFixed(2)}`;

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

        <!-- Header Right City (AHMEDABAD) -->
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

        <!-- Event Title & Sub-Heading (lighter) & Multi-line Subtitle -->
        ${renderLines(titleBlock.lines, {
          x: 32,
          startY: titleStartY,
          lineGap: 0,
          fontSize: titleBlock.fontSize,
          fontType: "dm-sans-bold",
          letterSpacing: titleBlock.letterSpacing,
          fill: "#0E2037",
        })}
        ${
          subheadingBlock.lines.length > 0
            ? renderLines(subheadingBlock.lines, {
                x: 33,
                startY: subheadingStartY,
                lineGap: subheadingLineGap,
                fontSize: subheadingBlock.fontSize,
                fontType: "dm-sans-regular",
                letterSpacing: subheadingBlock.letterSpacing,
                fill: "#465771",
              })
            : ""
        }
        ${renderLines(subtitleBlock.lines, {
          x: 33,
          startY: subtitleStartY,
          lineGap: subtitleLineGap,
          fontSize: subtitleBlock.fontSize,
          fontType: "dm-sans-bold",
          letterSpacing: subtitleBlock.letterSpacing,
          fill: "#0E2037",
        })}

        <!-- Horizontal Rule 1 -->
        <line x1="32" y1="${rule1Y}" x2="584" y2="${rule1Y}" stroke="#CBD5E1" stroke-width="1" />

        <!-- Column 1: DATE & TIME -->
        ${renderTextPath({
          text: "DATE & TIME",
          x: 33,
          y: metaLabelY,
          fontSize: 12.3,
          fontType: "dm-mono",
          align: "left",
          letterSpacing: 1.45,
          fill: "#465771",
        })}
        ${renderLines(dateBlock.lines, {
          x: 33,
          startY: valueStartY,
          lineGap: 24,
          fontSize: dateBlock.fontSize,
          fontType: "dm-sans-bold",
          letterSpacing: dateBlock.letterSpacing,
          fill: "#0E2037",
        })}
        ${renderLines(timeBlock.lines, {
          x: 33,
          startY: timeStartY,
          lineGap: timeLineGap,
          fontSize: timeBlock.fontSize,
          fontType: "dm-sans-regular",
          letterSpacing: timeBlock.letterSpacing,
          fill: "#465771",
        })}

        <!-- Column 2: VENUE (word-wrapped cleanly for full venue + full address) -->
        ${renderTextPath({
          text: "VENUE",
          x: 309,
          y: metaLabelY,
          fontSize: 12.3,
          fontType: "dm-mono",
          align: "left",
          letterSpacing: 1.45,
          fill: "#465771",
        })}
        ${renderLines(venueNameBlock.lines, {
          x: 309,
          startY: valueStartY,
          lineGap: venueNameLineGap,
          fontSize: venueNameBlock.fontSize,
          fontType: "dm-sans-bold",
          letterSpacing: venueNameBlock.letterSpacing,
          fill: "#0E2037",
        })}
        ${renderLines(addressBlock.lines, {
          x: 309,
          startY: addressStartY,
          lineGap: addressLineGap,
          fontSize: addressBlock.fontSize,
          fontType: "dm-sans-regular",
          letterSpacing: addressBlock.letterSpacing,
          fill: "#465771",
        })}

        <!-- Horizontal Rule 2 -->
        <line x1="32" y1="${rule2Y}" x2="584" y2="${rule2Y}" stroke="#CBD5E1" stroke-width="1" />

        <!-- Attendee (Title Case) & Verified Status -->
        ${renderTextPath({
          text: "ATTENDEE",
          x: 33,
          y: attendeeBaselineY,
          fontSize: 12.5,
          fontType: "dm-mono",
          align: "left",
          letterSpacing: 1.3,
          fill: "#465771",
        })}
        ${renderTextPath({
          text: formattedAttendeeName,
          x: 128,
          y: attendeeNameBaselineY,
          fontSize: attendeeFontSize,
          fontType: "dm-sans-bold",
          align: "left",
          letterSpacing: -0.54,
          fill: "#0E2037",
        })}

        <!-- Verified Check Icon & Label -->
        <circle cx="411" cy="${badgeCircleCy}" r="8.5" fill="#00705B" />
        <path d="${checkPath}" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
        ${renderTextPath({
          text: badgeLabel,
          x: 428,
          y: badgeTextBaselineY,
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
