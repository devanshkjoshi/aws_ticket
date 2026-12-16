import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { generateCodedPassSvg, type CodedPassData } from "./coded-pass-svg";

export type PassPdfData = CodedPassData;

/**
 * Generates the official AWS SBG LJIET horizontal Boarding Pass PDF ticket.
 * Matches Cloud-Ignite-Boarding-Pass.pdf (0.65 scale on 924x450 design canvas -> 600.6x292.5pt)
 * using 216 DPI sharp rasterization (~332 effective print DPI) for crisp edges & compact attachments.
 */
export async function generatePassPdf(data: PassPdfData): Promise<Buffer> {
  const svgString = await generateCodedPassSvg(data);

  const jpgBuffer = await sharp(Buffer.from(svgString), { density: 216 })
    .flatten({ background: "#E7EBF1" })
    .jpeg({ quality: 94, chromaSubsampling: "4:4:4" })
    .toBuffer();

  const pdfDoc = await PDFDocument.create();
  const pageWidth = 600.6;
  const pageHeight = 292.5;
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
