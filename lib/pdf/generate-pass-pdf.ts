import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { generateCodedPassSvg, type CodedPassData } from "./coded-pass-svg";

export type PassPdfData = CodedPassData;

/**
 * Generates the official AWS SBG LJIET vertical PDF Ticket matching the web ticket design.
 * Renders pure SVG + opentype SVG paths via sharp into a crisp portrait PDF.
 * Uses 150 DPI JPEG stream (~250 effective print DPI on 408x816pt) for 5-8x faster
 * encoding and compact SMTP attachments while preserving sharp typography & QR edges.
 */
export async function generatePassPdf(data: PassPdfData): Promise<Buffer> {
  const svgString = await generateCodedPassSvg(data);

  const jpgBuffer = await sharp(Buffer.from(svgString), { density: 150 })
    .flatten({ background: "#EEF2F6" })
    .jpeg({ quality: 92, chromaSubsampling: "4:4:4" })
    .toBuffer();

  // Aspect ratio matches SVG 680 x 1360 (1 : 2 portrait ticket)
  const pdfDoc = await PDFDocument.create();
  const pageWidth = 408;
  const pageHeight = 816;
  const page = pdfDoc.addPage([pageWidth, pageHeight]);

  const img = await pdfDoc.embedJpg(jpgBuffer);
  page.drawImage(img, {
    x: 0,
    y: 0,
    width: pageWidth,
    height: pageHeight,
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
