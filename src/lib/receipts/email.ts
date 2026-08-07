import { Resend } from "resend";
import { renderReceiptEmailHtml, type ReceiptEmailOptions } from "./template";

export interface SendReceiptEmailInput {
  to: string;
  associationName: string;
  logoUrl?: string | null;
  signature?: string | null;
  receipt: ReceiptEmailOptions["receipt"];
  receiptPng: Buffer;
  receiptPdf: Buffer;
}

/**
 * Sends the e-receipt email (PDF + PNG attachments, receipt inlined).
 * Throws on failure so callers can log and surface the error.
 */
export async function sendReceiptEmail(input: SendReceiptEmailInput): Promise<string> {
  const { to, associationName, logoUrl, signature, receipt, receiptPng, receiptPdf } = input;

  if (!process.env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY is not configured.");
  }

  const resend = new Resend(process.env.RESEND_API_KEY);

  const html = renderReceiptEmailHtml({
    associationName,
    logoUrl,
    signature,
    receipt,
  });

  const { data, error } = await resend.emails.send({
    from: process.env.EMAIL_FROM ?? "Computing Association <onboarding@resend.dev>",
    to,
    subject: `Receipt ${receipt.receiptNumber} from ${associationName}`,
    html,
    attachments: [
      {
        filename: `Receipt-${receipt.receiptNumber}.pdf`,
        content: receiptPdf,
      },
      {
        filename: `Receipt-${receipt.receiptNumber}.png`,
        content: receiptPng,
        contentId: "receipt-preview",
      },
    ],
  });

  if (error) {
    throw new Error(error.message ?? "Failed to send the receipt email.");
  }

  return data?.id ?? "sent";
}
