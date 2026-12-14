import fs from "fs";
import path from "path";
import QRCode from "qrcode";
import { buildOpaqueQrPayload } from "@/lib/qr/payload";
import { renderTextPath } from "./text-to-path";
import { formatInr, type TaxLineItem } from "@/lib/pricing";

export interface CodedPassData {
  passCode: string;
  registrationCode?: string;
  qrToken?: string;
  verifyBaseUrl?: string;
  attendeeName: string;
  enrollmentId: string;
  passTypeName?: string;
  eventTitle?: string;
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

function wrapText(text: string, maxChars: number): string[] {
  const words = (text || "").trim().split(/\s+/);
  const lines: string[] = [];
  let curr = "";
  for (const w of words) {
    if ((curr + " " + w).trim().length <= maxChars) {
      curr = (curr + " " + w).trim();
    } else {
      if (curr) lines.push(curr);
      curr = w;
    }
  }
  if (curr) lines.push(curr);
  return lines;
}

const EMBLEM_DATA_URI: string = (() => {
  try {
    const emblemPath = path.join(process.cwd(), "public", "assets", "aws-sbg-logo-circle.png");
    if (fs.existsSync(emblemPath)) {
      return `data:image/png;base64,${fs.readFileSync(emblemPath).toString("base64")}`;
    }
  } catch {}
  return "";
})();

export async function generateCodedPassSvg(data: CodedPassData): Promise<string> {
  const {
    passCode = "AWS26-PASS01",
    registrationCode,
    qrToken,
    attendeeName = "Attendee",
    enrollmentId = "AWS-2026-01",
    passTypeName = "Builder Pass",
    eventTitle = "AWS Student Builder Group — Cloud Ignite 2026",
    eventCategory = "AWS COMMUNITY EVENT",
    department = "Cloud & DevOps",
    foodOption,
    selectedTrack,
    eventDate = "20 Dec 2026",
    eventTime = "9:00 AM Onwards",
    venueName = "LJIET Auditorium",
    venueLocation = "Ahmedabad",
    baseAmount = 0,
    discountAmount = 0,
    couponCode,
    convenienceFee = 0,
    taxAmount = 0,
    taxBreakdown = [],
    paidAmount,
    paymentStatus = "Completed",
    paymentDate,
    txnId,
    ticketDesign,
  } = data;

  const accentColor = ticketDesign?.accentColor || "#FF9900";
  const secondaryColor = ticketDesign?.secondaryColor || "#0972D3";
  const organizerBranding = ticketDesign?.organizerBranding || "AWS SBG LJIET";
  const bannerSubtitle = ticketDesign?.bannerSubtitle || "Build on AWS · Talks, Labs & Community Networking";

  const resolvedPaid =
    paidAmount !== undefined
      ? Number(paidAmount)
      : Math.max(0, Number(baseAmount) - Number(discountAmount) + Number(convenienceFee) + Number(taxAmount));

  // Encode ONLY the opaque, non-guessable validation token (never a URL/link)
  // so passes can only be verified inside our authenticated Gate Scanner.
  const qrPayload = buildOpaqueQrPayload(qrToken, passCode);

  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    errorCorrectionLevel: "M",
    margin: 3,
    width: 560,
    color: {
      dark: "#000000",
      light: "#FFFFFF",
    },
  });

  const isLongBrand = organizerBranding.length > 22;
  const logoX = isLongBrand ? 148 : 232;
  const logoCx = logoX + 19;
  const brandTextX = logoX + 48;
  const brandFontSize = isLongBrand ? 15.5 : 19;

  const emblemDataUri = EMBLEM_DATA_URI;

  // Vertical Ticket Proportions matching AllEvents layout (680 x 1360)
  const width = 680;
  const height = 1360;

  const cardX = 34;
  const cardW = width - cardX * 2; // 612

  const titleLines = wrapText(eventTitle, 36).slice(0, 2);
  const bannerTitleLines = wrapText(eventTitle, 44).slice(0, 2);
  const venueFull = venueLocation && !venueName.includes(venueLocation)
    ? `${venueName}, ${venueLocation}, India`
    : venueName;
  const venueLines = wrapText(venueFull, 44).slice(0, 2);

  const subMeta = [
    selectedTrack,
    foodOption && foodOption !== "Not Included" ? foodOption : "",
  ]
    .filter(Boolean)
    .join(" | ");
  const tierLineText = `${passTypeName}${subMeta ? ` | ${subMeta}` : ""}`.slice(0, 36);

  // Build Payment Summary dynamic rows
  const paymentRows: Array<{ label: string; value: string; color?: string }> = [
    { label: "Ticket price", value: `INR ${formatInr(baseAmount)}` },
  ];
  if (Number(discountAmount) > 0) {
    paymentRows.push({
      label: `Discount${couponCode ? ` (${couponCode})` : ""}`,
      value: `- INR ${formatInr(discountAmount)}`,
      color: "#15803D",
    });
  }
  if (Number(convenienceFee) > 0) {
    paymentRows.push({ label: "Convenience fee", value: `INR ${formatInr(convenienceFee)}` });
  }

  const taxRows: Array<{ label: string; value: string }> =
    taxBreakdown.length > 0
      ? taxBreakdown.map((t) => ({ label: t.label, value: `INR ${formatInr(t.amount)}` }))
      : Number(taxAmount) > 0
        ? [{ label: "Taxes", value: `INR ${formatInr(taxAmount)}` }]
        : [];

  const displayPayDate = paymentDate || new Date().toISOString().split("T")[0];
  const displayTxn = txnId || `AWS-${passCode}`;

  // Scalloped notches along bottom edge of card 1
  const scallops = Array.from({ length: 26 }, (_, i) => {
    const cx = cardX + 12 + i * 23.5;
    return `<circle cx="${cx}" cy="926" r="7" fill="#EEF2F6" />`;
  }).join("\n");

  const svg = `
  <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="heroGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#161E2D" />
        <stop offset="100%" stop-color="#0F172A" />
      </linearGradient>
      <pattern id="gridPat" width="24" height="24" patternUnits="userSpaceOnUse">
        <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#94A3B8" stroke-opacity="0.12" stroke-width="1" />
      </pattern>
      <clipPath id="hdrLogoClip">
        <circle cx="${logoCx}" cy="64" r="19" />
      </clipPath>
      <clipPath id="qrBadgeClip">
        <circle cx="340" cy="596" r="18" />
      </clipPath>
    </defs>

    <!-- Slate Backdrop -->
    <rect width="${width}" height="${height}" fill="#EEF2F6" />

    <!-- ================================================================ -->
    <!-- CARD 1: MAIN TICKET CARD                                         -->
    <!-- ================================================================ -->
    <rect x="${cardX}" y="28" width="${cardW}" height="898" rx="22" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.5" />

    <!-- Brand Header -->
    ${emblemDataUri ? `<image href="${emblemDataUri}" x="${logoX}" y="45" width="38" height="38" clip-path="url(#hdrLogoClip)" />` : `<circle cx="${logoCx}" cy="64" r="19" fill="#161E2D" />`}
    ${renderTextPath({
      text: organizerBranding.slice(0, 40),
      x: brandTextX,
      y: 70,
      fontSize: brandFontSize,
      fontType: "black",
      align: "left",
      fill: "#161E2D",
    })}
    <line x1="${cardX}" y1="100" x2="${cardX + cardW}" y2="100" stroke="#F1F5F9" stroke-width="1.5" />

    <!-- Banner Strip -->
    <rect x="${cardX + 22}" y="118" width="${cardW - 44}" height="122" rx="14" fill="url(#heroGrad)" />
    <rect x="${cardX + 22}" y="118" width="${cardW - 44}" height="122" rx="14" fill="url(#gridPat)" />
    <rect x="${cardX + 38}" y="134" width="176" height="22" rx="11" fill="${accentColor}" />
    ${renderTextPath({
      text: eventCategory.toUpperCase().slice(0, 22),
      x: cardX + 126,
      y: 149,
      fontSize: 10,
      fontType: "black",
      align: "center",
      fill: "#161E2D",
    })}
    ${renderTextPath({
      text: "LJIET CHAPTER",
      x: cardX + cardW - 40,
      y: 149,
      fontSize: 11,
      fontType: "bold",
      align: "right",
      fill: "#CBD5E1",
    })}
    ${bannerTitleLines
      .map((line, idx) =>
        renderTextPath({
          text: line,
          x: cardX + 38,
          y: 182 + idx * 21,
          fontSize: bannerTitleLines.length > 1 ? 17 : 20,
          fontType: "black",
          align: "left",
          fill: "#FFFFFF",
        })
      )
      .join("\n")}
    ${renderTextPath({
      text: bannerSubtitle.slice(0, 56),
      x: cardX + 38,
      y: bannerTitleLines.length > 1 ? 226 : 216,
      fontSize: 12,
      fontType: "regular",
      align: "left",
      fill: "#CBD5E1",
    })}

    <!-- YOU ARE ATTENDING + Event Title -->
    ${renderTextPath({
      text: "YOU ARE ATTENDING",
      x: cardX + 26,
      y: 274,
      fontSize: 11,
      fontType: "bold",
      align: "left",
      letterSpacing: 1.5,
      fill: "#64748B",
    })}
    ${titleLines
      .map((line, idx) =>
        renderTextPath({
          text: line,
          x: cardX + 26,
          y: 304 + idx * 28,
          fontSize: 23,
          fontType: "black",
          align: "left",
          fill: "#0F172A",
        })
      )
      .join("\n")}

    <!-- Date & Time Row (Crisp Calendar Icon) -->
    <rect x="${cardX + 26}" y="352" width="34" height="34" rx="9" fill="#E0F2FE" />
    <g transform="translate(${cardX + 34}, 360)" fill="none" stroke="#0972D3" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="2" y="3.5" width="14" height="13" rx="2" />
      <line x1="6" y1="1.5" x2="6" y2="4.5" />
      <line x1="12" y1="1.5" x2="12" y2="4.5" />
      <line x1="2" y1="8" x2="16" y2="8" />
      <circle cx="6" cy="11.5" r="0.8" fill="#0972D3" stroke="none" />
      <circle cx="9" cy="11.5" r="0.8" fill="#0972D3" stroke="none" />
      <circle cx="12" cy="11.5" r="0.8" fill="#0972D3" stroke="none" />
    </g>
    ${renderTextPath({
      text: `${eventDate} · ${eventTime} (IST)`,
      x: cardX + 70,
      y: 375,
      fontSize: 15,
      fontType: "bold",
      align: "left",
      fill: "#1E293B",
    })}

    <!-- Venue Row (Crisp Map Pin Icon) -->
    <rect x="${cardX + 26}" y="396" width="34" height="34" rx="9" fill="#FFE4E6" />
    <g transform="translate(${cardX + 34}, 404)" fill="none" stroke="#E11D48" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M9 1.5C5.96 1.5 3.5 3.96 3.5 7c0 4.1 5.5 9.5 5.5 9.5s5.5-5.4 5.5-9.5c0-3.04-2.46-5.5-5.5-5.5z" fill="#E11D48" fill-opacity="0.14" />
      <circle cx="9" cy="7" r="2" fill="#E11D48" stroke="none" />
    </g>
    ${venueLines
      .map((line, idx) =>
        renderTextPath({
          text: line,
          x: cardX + 70,
          y: 416 + idx * 19,
          fontSize: 14,
          fontType: "bold",
          align: "left",
          fill: "#1E293B",
        })
      )
      .join("\n")}

    <!-- Your Tickets Header -->
    ${renderTextPath({
      text: "Your Tickets",
      x: cardX + 26,
      y: 468,
      fontSize: 16,
      fontType: "black",
      align: "left",
      fill: "#0F172A",
    })}

    <!-- Inner Ticket QR Box -->
    <rect x="${cardX + 26}" y="484" width="${cardW - 52}" height="414" rx="16" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.5" />

    <!-- Centered Unobstructed High-Contrast QR Code -->
    <image href="${qrDataUrl}" x="230" y="494" width="220" height="220" />

    <!-- Attendee & Booking ID Row -->
    ${renderTextPath({
      text: "ATTENDEE",
      x: cardX + 48,
      y: 744,
      fontSize: 11,
      fontType: "bold",
      align: "left",
      fill: "#94A3B8",
    })}
    ${renderTextPath({
      text: attendeeName.slice(0, 26),
      x: cardX + 48,
      y: 769,
      fontSize: 18,
      fontType: "black",
      align: "left",
      fill: "#0F172A",
    })}
    ${renderTextPath({
      text: `${enrollmentId} · ${department}`.slice(0, 32),
      x: cardX + 48,
      y: 790,
      fontSize: 12,
      fontType: "regular",
      align: "left",
      fill: "#64748B",
    })}

    ${renderTextPath({
      text: "TICKET ID",
      x: cardX + cardW - 48,
      y: 744,
      fontSize: 11,
      fontType: "bold",
      align: "right",
      fill: "#94A3B8",
    })}
    ${renderTextPath({
      text: `#${passCode}`,
      x: cardX + cardW - 48,
      y: 769,
      fontSize: 18,
      fontType: "black",
      align: "right",
      fill: "#0F172A",
    })}
    ${
      registrationCode
        ? renderTextPath({
            text: `REG: ${registrationCode}`,
            x: cardX + cardW - 48,
            y: 790,
            fontSize: 11,
            fontType: "bold",
            align: "right",
            fill: "#64748B",
          })
        : ""
    }

    <!-- Divider & Pass Tier Row (Crisp Ticket Icon) -->
    <line x1="${cardX + 44}" y1="812" x2="${cardX + cardW - 44}" y2="812" stroke="#F1F5F9" stroke-width="1.5" />
    <g transform="translate(${cardX + 44}, 839)" fill="none" stroke="${secondaryColor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M2 5a1.5 1.5 0 0 1 1.5-1.5h11A1.5 1.5 0 0 1 16 5v2.2a1.8 1.8 0 0 0 0 3.6V13a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 2 13v-2.2a1.8 1.8 0 0 0 0-3.6V5z" fill="${secondaryColor}" fill-opacity="0.12" />
      <line x1="7" y1="4" x2="7" y2="14" stroke-dasharray="2 2" />
    </g>
    ${renderTextPath({
      text: tierLineText,
      x: cardX + 70,
      y: 853,
      fontSize: 14,
      fontType: "bold",
      align: "left",
      fill: "#334155",
    })}
    ${renderTextPath({
      text: Number(baseAmount) === 0 ? "Free" : `INR ${formatInr(baseAmount)}`,
      x: cardX + cardW - 48,
      y: 853,
      fontSize: 15,
      fontType: "black",
      align: "right",
      fill: "#0F172A",
    })}

    <!-- Scalloped Edge -->
    ${scallops}

    <!-- ================================================================ -->
    <!-- CARD 2: PAYMENT SUMMARY CARD                                     -->
    <!-- ================================================================ -->
    <rect x="${cardX}" y="948" width="${cardW}" height="384" rx="22" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.5" />

    ${renderTextPath({
      text: "Payment Summary",
      x: cardX + 28,
      y: 990,
      fontSize: 20,
      fontType: "black",
      align: "left",
      fill: "#0F172A",
    })}

    <!-- Status Pill -->
    ${renderTextPath({
      text: "Status:",
      x: cardX + 28,
      y: 1022,
      fontSize: 13,
      fontType: "regular",
      align: "left",
      fill: "#64748B",
    })}
    <rect x="${cardX + 82}" y="1006" width="96" height="24" rx="12" fill="#ECFDF5" stroke="#A7F3D0" stroke-width="1" />
    ${renderTextPath({
      text: paymentStatus,
      x: cardX + 130,
      y: 1022,
      fontSize: 12,
      fontType: "bold",
      align: "center",
      fill: "#047857",
    })}
    ${renderTextPath({
      text: displayPayDate,
      x: cardX + 190,
      y: 1022,
      fontSize: 13,
      fontType: "regular",
      align: "left",
      fill: "#94A3B8",
    })}

    <!-- Fee & Discount Breakdown Rows -->
    ${paymentRows
      .map((row, idx) => {
        const y = 1058 + idx * 26;
        return `
          ${renderTextPath({ text: row.label, x: cardX + 28, y, fontSize: 14, fontType: "regular", align: "left", fill: row.color || "#475569" })}
          ${renderTextPath({ text: row.value, x: cardX + cardW - 28, y, fontSize: 14, fontType: "bold", align: "right", fill: row.color || "#0F172A" })}
        `;
      })
      .join("\n")}

    ${taxRows.length > 0 ? `
      ${renderTextPath({
        text: "TAXES COLLECTED BY AWS SBG LJIET",
        x: cardX + 28,
        y: 1058 + paymentRows.length * 26 + 10,
        fontSize: 11,
        fontType: "bold",
        align: "left",
        fill: "#94A3B8",
      })}
      ${taxRows
        .map((t, idx) => {
          const y = 1058 + paymentRows.length * 26 + 34 + idx * 22;
          return `
            ${renderTextPath({ text: t.label, x: cardX + 38, y, fontSize: 13, fontType: "regular", align: "left", fill: "#64748B" })}
            ${renderTextPath({ text: t.value, x: cardX + cardW - 28, y, fontSize: 13, fontType: "bold", align: "right", fill: "#334155" })}
          `;
        })
        .join("\n")}
    ` : ""}

    <!-- Paid Amount Total -->
    <line x1="${cardX + 28}" y1="1232" x2="${cardX + cardW - 28}" y2="1232" stroke="#E2E8F0" stroke-width="1.5" />
    ${renderTextPath({
      text: "Paid Amount",
      x: cardX + 28,
      y: 1266,
      fontSize: 17,
      fontType: "black",
      align: "left",
      fill: "#0F172A",
    })}
    ${renderTextPath({
      text: `INR ${formatInr(resolvedPaid)}`,
      x: cardX + cardW - 28,
      y: 1266,
      fontSize: 18,
      fontType: "black",
      align: "right",
      fill: "#0F172A",
    })}

    <!-- TXN ID Pill -->
    ${renderTextPath({
      text: "TXN ID:",
      x: cardX + 28,
      y: 1304,
      fontSize: 12,
      fontType: "bold",
      align: "left",
      fill: "#94A3B8",
    })}
    <rect x="${cardX + 84}" y="1287" width="320" height="24" rx="6" fill="#F1F5F9" />
    ${renderTextPath({
      text: String(displayTxn).slice(0, 38),
      x: cardX + 94,
      y: 1303,
      fontSize: 12,
      fontType: "regular",
      align: "left",
      fill: "#475569",
    })}
  </svg>
  `.trim();

  return svg;
}
