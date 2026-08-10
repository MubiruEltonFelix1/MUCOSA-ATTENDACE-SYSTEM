import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import { formatDate } from "@/lib/utils";
import { verifyUrl } from "@/lib/qr";
import { generateCardFiles, type CardData } from "@/lib/cards/generate";
import { sendMembershipEmail } from "@/lib/email/send";
import type { AppSettings, Member } from "@/lib/types";

/**
 * Builds the card data object for a member + the current settings.
 */
export async function buildCardData(
  member: Pick<
    Member,
    | "full_name"
    | "registration_number"
    | "membership_id"
    | "phone_number"
    | "membership_year"
    | "payment_date"
    | "status"
    | "verify_code"
  >,
  settings: AppSettings
): Promise<CardData> {
  return {
    associationName: settings.association_name,
    logoUrl: settings.logo_url,
    memberName: member.full_name,
    registrationNumber: member.registration_number,
    membershipId: member.membership_id,
    phoneNumber: member.phone_number,
    membershipYear: member.membership_year,
    paymentDate: member.payment_date,
    status: member.status,
    verifyCode: member.verify_code ?? null,
    qrContent: verifyUrl(member.membership_id),
    template: settings.card_template,
    accentColor: settings.accent_color,
  };
}

export interface EmailCardResult {
  ok: boolean;
  error?: string;
}

/**
 * Generates the membership card (PNG + PDF), emails it to the member,
 * records the attempt in email_history and stamps card_generated_at.
 */
export async function emailMembershipCard(
  member: Member,
  settings: AppSettings
): Promise<EmailCardResult> {
  const supabase = await createClient();

  const cardData = await buildCardData(member, settings);
  const { png, pdf } = await generateCardFiles(cardData);

  try {
    await sendMembershipEmail({
      to: member.email,
      associationName: settings.association_name,
      logoUrl: settings.logo_url,
      details: {
        memberName: member.full_name,
        registrationNumber: member.registration_number,
        membershipId: member.membership_id,
        phoneNumber: member.phone_number,
        paymentDate: formatDate(member.payment_date),
        membershipYear: member.membership_year,
      },
      signature: settings.email_signature,
      verifyUrl: verifyUrl(member.membership_id),
      cardPng: png,
      cardPdf: pdf,
    });

    await supabase.from("email_history").insert({
      member_id: member.id,
      status: "sent",
    });
    await supabase
      .from("members")
      .update({ card_generated_at: new Date().toISOString() })
      .eq("id", member.id);

    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to send email.";
    await supabase.from("email_history").insert({
      member_id: member.id,
      status: "failed",
      error: message.slice(0, 500),
    });
    return { ok: false, error: message };
  }
}
