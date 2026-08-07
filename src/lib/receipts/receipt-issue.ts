import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";
import { generateReceiptFiles, type ReceiptData } from "@/lib/receipts/generate";
import { sendReceiptEmail } from "@/lib/receipts/email";
import type { AppSettings, Receipt } from "@/lib/types";

export async function buildReceiptData(
  receipt: Receipt,
  settings: AppSettings
): Promise<ReceiptData> {
  return {
    associationName: settings.association_name,
    logoUrl: settings.logo_url,
    receiptNumber: receipt.receipt_number,
    payerName: receipt.payer_name,
    payerEmail: receipt.payer_email,
    payerPhone: receipt.payer_phone,
    memberMembershipId: null, // filled by the caller when a member is linked
    description: receipt.description,
    amount: Number(receipt.amount),
    paymentMethod: receipt.payment_method,
    paymentDate: receipt.payment_date,
    notes: receipt.notes,
    accentColor: settings.accent_color,
    signatureUrl: settings.signature_url,
    signatoryName: settings.signatory_name,
    signatoryTitle: settings.signatory_title,
    currency: settings.currency,
  };
}

export interface EmailReceiptResult {
  ok: boolean;
  error?: string;
}

/**
 * Generates the receipt (PNG + PDF), emails it to the payer, and stamps
 * emailed_at. Throws nothing — returns the outcome.
 */
export async function emailReceipt(
  receipt: Receipt,
  settings: AppSettings
): Promise<EmailReceiptResult> {
  if (!receipt.payer_email) {
    return { ok: false, error: "This receipt has no payer email address." };
  }

  const supabase = await createClient();

  // Resolve the linked member's membership ID for the receipt header.
  let memberMembershipId: string | null = null;
  if (receipt.member_id) {
    const { data: member } = await supabase
      .from("members")
      .select("membership_id")
      .eq("id", receipt.member_id)
      .maybeSingle();
    memberMembershipId = member?.membership_id ?? null;
  }

  const data = await buildReceiptData(receipt, settings);
  data.memberMembershipId = memberMembershipId;
  const { png, pdf } = await generateReceiptFiles(data);

  try {
    await sendReceiptEmail({
      to: receipt.payer_email,
      associationName: settings.association_name,
      logoUrl: settings.logo_url,
      signature: settings.email_signature,
      receipt: {
        receiptNumber: receipt.receipt_number,
        payerName: receipt.payer_name,
        description: receipt.description,
        amount: Number(receipt.amount),
        paymentMethod: receipt.payment_method,
        paymentDate: formatDate(receipt.payment_date),
        currency: settings.currency,
      },
      receiptPng: png,
      receiptPdf: pdf,
    });

    await supabase
      .from("receipts")
      .update({ emailed_at: new Date().toISOString() })
      .eq("id", receipt.id);

    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to send the receipt email." };
  }
}
