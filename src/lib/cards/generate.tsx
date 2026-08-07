import satori from "satori";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { CardView, type CardData } from "./card-view";
import { RENDER_FONTS } from "@/lib/fonts";
import { imageDataUri } from "@/lib/logo";
import { generateQrDataUri } from "@/lib/qr";

export { type CardData };

export const CARD_W = 1050;
export const CARD_H = 660;
/** Render scale for crisp downloads (satori renders at CARD_W * SCALE). */
export const CARD_SCALE = 2;

/**
 * Renders the card as SVG. satori converts all text into vector paths, so
 * rasterization never depends on the platform's fonts.
 */
export async function renderCardSvg(data: CardData): Promise<string> {
  const [qrUri, logoUri] = await Promise.all([
    generateQrDataUri(data.qrContent),
    imageDataUri(data.logoUrl),
  ]);

  return satori(<CardView data={data} qrUri={qrUri} logoUri={logoUri} />, {
    width: CARD_W * CARD_SCALE,
    height: CARD_H * CARD_SCALE,
    fonts: RENDER_FONTS,
  });
}

/**
 * Rasterizes the card to a high-resolution PNG buffer.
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
