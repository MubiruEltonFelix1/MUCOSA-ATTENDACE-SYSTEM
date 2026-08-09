import satori from "satori";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { ReceiptView, type ReceiptData } from "./receipt-view";
import { RENDER_FONTS } from "@/lib/fonts";
import { imageDataUri } from "@/lib/logo";
import { generateQrDataUri, verifyReceiptUrl } from "@/lib/qr";

export { type ReceiptData };

/** A5 portrait at 300 DPI. */
export const RECEIPT_W = 1748;
export const RECEIPT_H = 2480;

/**
 * Renders the receipt as SVG. satori converts all text into vector paths,
 * so rasterization never depends on the platform's fonts.
 */
export async function renderReceiptSvg(data: ReceiptData): Promise<string> {
  const [logoUri, signatureUri, qrUri] = await Promise.all([
    imageDataUri(data.logoUrl),
    data.signatureUrl ? imageDataUri(data.signatureUrl) : Promise.resolve(null),
    generateQrDataUri(verifyReceiptUrl(data.receiptNumber)),
  ]);
  return satori(
    <ReceiptView data={data} logoUri={logoUri} signatureUri={signatureUri} qrUri={qrUri} />,
    {
      width: RECEIPT_W,
      height: RECEIPT_H,
      fonts: RENDER_FONTS,
    }
  );
}

export async function generateReceiptPng(data: ReceiptData): Promise<Buffer> {
  const svg = await renderReceiptSvg(data);
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** A5 page: 148mm × 210mm in PDF points. */
const MM_TO_PT = 72 / 25.4;
const PDF_W = 148 * MM_TO_PT;
const PDF_H = 210 * MM_TO_PT;

export async function generateReceiptPdf(png: Buffer): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const img = await doc.embedPng(png);
  const page = doc.addPage([PDF_W, PDF_H]);
  page.drawImage(img, { x: 0, y: 0, width: PDF_W, height: PDF_H });
  return Buffer.from(await doc.save({ useObjectStreams: true }));
}

export async function generateReceiptFiles(
  data: ReceiptData
): Promise<{ png: Buffer; pdf: Buffer }> {
  const png = await generateReceiptPng(data);
  const pdf = await generateReceiptPdf(png);
  return { png, pdf };
}
