import QRCode from "qrcode";

/**
 * Generates a PNG QR code buffer for the given content.
 */
export async function generateQrPng(content: string): Promise<Buffer> {
  return QRCode.toBuffer(content, {
    type: "png",
    width: 640,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#0f172a", light: "#ffffff" },
  });
}

/**
 * Generates a QR code as a base64 data URI (for embedding in SVG/HTML).
 */
export async function generateQrDataUri(content: string): Promise<string> {
  const png = await generateQrPng(content);
  return `data:image/png;base64,${png.toString("base64")}`;
}

/**
 * The URL a membership QR code points at. Contains only the membership ID
 * in the path — no personal information.
 */
export function verifyUrl(membershipId: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return `${base}/verify/${encodeURIComponent(membershipId)}`;
}

/**
 * The URL a receipt QR code points at — proves the receipt was officially
 * issued by the association.
 */
export function verifyReceiptUrl(receiptNumber: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return `${base}/verify-receipt/${encodeURIComponent(receiptNumber)}`;
}
