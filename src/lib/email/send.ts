import { Resend } from "resend";
import { renderEmailHtml, type EmailTemplateOptions } from "./template";

export interface SendMembershipEmailInput {
  to: string;
  associationName: string;
  logoUrl?: string | null;
  details: EmailTemplateOptions["details"];
  signature?: string | null;
  verifyUrl: string;
  cardPng: Buffer;
  cardPdf: Buffer;
}

/**
 * Sends the membership card email (PNG + PDF attachments, card inlined).
 * Throws on failure so callers can log and surface the error.
 */
export async function sendMembershipEmail(input: SendMembershipEmailInput): Promise<string> {
  const { to, associationName, logoUrl, details, signature, verifyUrl, cardPng, cardPdf } = input;

  if (!process.env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY is not configured.");
  }

  const resend = new Resend(process.env.RESEND_API_KEY);

  const html = renderEmailHtml({
    associationName,
    logoUrl,
    details,
    signature,
    verifyUrl,
  });

  const { data, error } = await resend.emails.send({
    from: process.env.EMAIL_FROM ?? "Computing Association <onboarding@resend.dev>",
    to,
    subject: `Your ${associationName} Membership Card — ${details.membershipId}`,
    html,
    attachments: [
      {
        filename: `Membership-Card-${details.membershipId}.png`,
        content: cardPng,
        contentId: "membership-card",
      },
      {
        filename: `Membership-Card-${details.membershipId}.pdf`,
        content: cardPdf,
      },
    ],
  });

  if (error) {
    throw new Error(error.message ?? "Failed to send email.");
  }

  return data?.id ?? "sent";
}
