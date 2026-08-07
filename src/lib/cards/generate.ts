import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { renderCardSvg, type CardData, CARD_W, CARD_H } from "./svg";

/**
 * Rasterizes the card SVG to a high-resolution PNG buffer.
 */
export async function generateCardPng(data: CardData): Promise<Buffer> {
  const svg = await renderCardSvg(data);
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** CR80 card: 85.6mm × 54mm, converted to PDF points (72pt/inch). */
const MM_TO_PT = 72 / 25.4;
const PDF_W = 85.6 * MM_TO_PT;
const PDF_H = 54 * MM_TO_PT;

/**
 * Wraps the card PNG into a single-page PDF sized to a standard
 * CR80 (credit-card) landscape card.
 */
export async function generateCardPdf(png: Buffer): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const img = await doc.embedPng(png);
  const page = doc.addPage([PDF_W, PDF_H]);
  page.drawImage(img, {
    x: 0,
    y: 0,
    width: PDF_W,
    height: PDF_H,
  });
  return Buffer.from(await doc.save({ useObjectStreams: true }));
}

/**
 * Convenience: generate both formats at once.
 */
export async function generateCardFiles(
  data: CardData
): Promise<{ png: Buffer; pdf: Buffer }> {
  const png = await generateCardPng(data);
  const pdf = await generateCardPdf(png);
  return { png, pdf };
}

export { CARD_W, CARD_H, type CardData };
