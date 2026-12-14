import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import {
  renderTextPath,
  getFontCenterOffsetRatio,
  measureTextWidthPx,
} from "./text-to-path";
import {
  resolveCertificateFieldText,
  type CertificateRecipientData,
  type CertificateTemplateConfig,
} from "./certificate-types";

function buildDefaultCertificateBackgroundSvg(width: number, height: number): string {
  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${width}" height="${height}" fill="#FFFFFF" />
    <rect x="36" y="36" width="${width - 72}" height="${height - 72}" fill="none" stroke="#0F172A" stroke-width="6" rx="12" />
    <rect x="54" y="54" width="${width - 108}" height="${height - 108}" fill="none" stroke="#FF9900" stroke-width="2.5" rx="8" />
    ${renderTextPath({
      text: "AWS STUDENT BUILDER GROUP - LJIET CHAPTER",
      x: width / 2,
      y: Math.round(height * 0.16),
      fontSize: Math.round(width * 0.015),
      fontType: "black",
      align: "center",
      letterSpacing: 3,
      fill: "#B45309",
    })}
    ${renderTextPath({
      text: "CERTIFICATE OF PARTICIPATION",
      x: width / 2,
      y: Math.round(height * 0.25),
      fontSize: Math.round(width * 0.036),
      fontType: "bold",
      align: "center",
      letterSpacing: 1.5,
      fill: "#0F172A",
    })}
    ${renderTextPath({
      text: "THIS CERTIFICATE IS PROUDLY PRESENTED TO",
      x: width / 2,
      y: Math.round(height * 0.36),
      fontSize: Math.round(width * 0.013),
      fontType: "regular",
      align: "center",
      letterSpacing: 2,
      fill: "#64748B",
    })}
    <line x1="${Math.round(width * 0.22)}" y1="${Math.round(height * 0.56)}" x2="${Math.round(width * 0.78)}" y2="${Math.round(height * 0.56)}" stroke="#CBD5E1" stroke-width="2" />
    ${renderTextPath({
      text: "for active participation in our AWS Student Builder Group technical session.",
      x: width / 2,
      y: Math.round(height * 0.64),
      fontSize: Math.round(width * 0.015),
      fontType: "regular",
      align: "center",
      fill: "#475569",
    })}
  </svg>`;
}

export async function resolveBackgroundImageBuffer(
  template: CertificateTemplateConfig
): Promise<{ buffer: Buffer; width: number; height: number }> {
  const fallbackW = Math.max(800, Number(template.canvasWidth) || 1600);
  const fallbackH = Math.max(600, Number(template.canvasHeight) || 1131);

  const src = String(template.backgroundDataUrl || "").trim();
  if (src.startsWith("data:image/")) {
    const commaIdx = src.indexOf(",");
    if (commaIdx !== -1) {
      const b64 = src.slice(commaIdx + 1);
      const rawBuf = Buffer.from(b64, "base64");
      const meta = await sharp(rawBuf).metadata();
      const origW = meta.width || fallbackW;
      const origH = meta.height || fallbackH;
      // Cap composite width to 1600px for crisp output & fast batch generation
      if (origW > 1600) {
        const resized = await sharp(rawBuf).resize({ width: 1600 }).toBuffer();
        const rMeta = await sharp(resized).metadata();
        return {
          buffer: resized,
          width: rMeta.width || 1600,
          height: rMeta.height || Math.round((1600 * origH) / origW),
        };
      }
      return { buffer: rawBuf, width: origW, height: origH };
    }
  } else if (/^https?:\/\//i.test(src)) {
    try {
      const res = await fetch(src, { cache: "no-store" });
      if (res.ok) {
        const arrBuf = await res.arrayBuffer();
        const rawBuf = Buffer.from(arrBuf);
        const meta = await sharp(rawBuf).metadata();
        const origW = meta.width || fallbackW;
        const origH = meta.height || fallbackH;
        if (origW > 1600) {
          const resized = await sharp(rawBuf).resize({ width: 1600 }).toBuffer();
          const rMeta = await sharp(resized).metadata();
          return {
            buffer: resized,
            width: rMeta.width || 1600,
            height: rMeta.height || Math.round((1600 * origH) / origW),
          };
        }
        return { buffer: rawBuf, width: origW, height: origH };
      }
    } catch {
      // Fallback cleanly to default blank certificate SVG
    }
  }

  const defaultSvg = buildDefaultCertificateBackgroundSvg(fallbackW, fallbackH);
  const renderedBuf = await sharp(Buffer.from(defaultSvg), { density: 144 })
    .png()
    .toBuffer();
  return { buffer: renderedBuf, width: fallbackW, height: fallbackH };
}

function sanitizeColor(hex: string | undefined): string {
  const v = String(hex || "").trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v) ? v : "#0F172A";
}

/**
 * Generates a personalized PDF certificate for one attendee.
 * Accepts an optional pre-decoded background buffer so batch sends (100+ attendees)
 * decode/fetch the image only ONCE instead of per attendee.
 */
export async function generateCertificatePdf(params: {
  template: CertificateTemplateConfig;
  recipient: CertificateRecipientData;
  preparedBackground?: { buffer: Buffer; width: number; height: number };
}): Promise<Buffer> {
  const { template, recipient } = params;
  const bg = params.preparedBackground || (await resolveBackgroundImageBuffer(template));
  const { width, height, buffer: bgBuffer } = bg;

  const textPaths = (template.elements || [])
    .map((el) => {
      const text = resolveCertificateFieldText(el, recipient);
      if (!text) return "";

      const mappedFontType =
        el.fontFamily === "serif-italic" ? "italic" : el.fontFamily || "bold";
      const baseFontSize = Math.max(10, (Number(el.fontSizePercent || 2.5) / 100) * width);
      const maxWidthPx = (Number(el.maxWidthPercent || 85) / 100) * width;
      const measuredWidth = measureTextWidthPx(text, baseFontSize, mappedFontType);
      const fontSize =
        measuredWidth > maxWidthPx && maxWidthPx > 40
          ? Math.max(10, baseFontSize * (maxWidthPx / measuredWidth))
          : baseFontSize;

      const x = (Number(el.xPercent ?? 50) / 100) * width;
      const centerY = (Number(el.yPercent ?? 50) / 100) * height;
      const baselineY = centerY + fontSize * getFontCenterOffsetRatio(mappedFontType);

      return renderTextPath({
        text,
        x,
        y: baselineY,
        fontSize,
        fontType: mappedFontType,
        align: el.align || "center",
        fill: sanitizeColor(el.color),
      });
    })
    .filter(Boolean)
    .join("\n");

  const overlaySvg = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">${textPaths}</svg>`;

  const compositedJpg = await sharp(bgBuffer)
    .composite([{ input: Buffer.from(overlaySvg), top: 0, left: 0 }])
    .flatten({ background: "#FFFFFF" })
    .jpeg({ quality: 93, chromaSubsampling: "4:4:4" })
    .toBuffer();

  // Preserve exact landscape or portrait aspect ratio at 72pt-normalized PDF size (842pt max side)
  const scale = 842 / Math.max(width, height);
  const pageWidth = Math.round(width * scale);
  const pageHeight = Math.round(height * scale);

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([pageWidth, pageHeight]);
  const jpgImage = await pdfDoc.embedJpg(compositedJpg);
  page.drawImage(jpgImage, {
    x: 0,
    y: 0,
    width: pageWidth,
    height: pageHeight,
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
