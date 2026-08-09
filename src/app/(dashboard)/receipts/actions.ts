"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { receiptSchema, validate } from "@/lib/validators";
import { getSettings } from "@/lib/settings";
import { emailReceipt } from "@/lib/receipts/receipt-issue";
import { getCurrentAdmin, isSuperAdmin } from "@/lib/admins";
import { logAudit } from "@/lib/audit";
import { requestDeletion } from "@/lib/delete-request";
import type { Member, Receipt } from "@/lib/types";

export interface ReceiptActionResult {
  ok: boolean;
  error?: string;
  receiptId?: string;
  receiptNumber?: string;
  emailError?: string;
  requested?: boolean;
}

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Looks up a member by membership ID so the receipt can be linked.
 */
async function resolveMember(
  membershipId: string | null
): Promise<{ member: Member | null; error?: string }> {
  if (!membershipId) return { member: null };
  const supabase = await createClient();
  const { data } = await supabase
    .from("members")
    .select("*")
    .ilike("membership_id", membershipId)
    .maybeSingle();
  return { member: (data as Member | null) ?? null };
}

/**
 * Creates a receipt. A member may be linked (by membership ID) to prefill
 * payer details — but receipts work for any payer.
 */
export async function createReceipt(
  input: {
    payer_name: string;
    payer_email: string;
    payer_phone: string;
    membership_id: string;
    description: string;
    amount: number;
    payment_method: "cash" | "mobile_money" | "bank_transfer" | "other";
    payment_date: string;
    notes: string;
  },
  mode: "save" | "save_and_email"
): Promise<ReceiptActionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const parsed = validate(receiptSchema, input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.issues[0]?.message ?? "Invalid input." };
  }
  const data = parsed.data;

  // Optional member link: resolve by membership ID and use their details
  // when the payer fields were left empty.
  const { member } = await resolveMember(data.membership_id);
  if (data.membership_id && !member) {
    return {
      ok: false,
      error: `No member found with ID “${data.membership_id}”. Leave the field empty for non-members.`,
    };
  }

  const settings = await getSettings();

  const { data: rows, error: regError } = await supabase.rpc("register_receipt", {
    p_prefix: settings.receipt_prefix,
    p_member_id: member?.id ?? null,
    p_payer_name: data.payer_name || member?.full_name || "",
    p_payer_email: data.payer_email ?? member?.email ?? null,
    p_payer_phone: data.payer_phone ?? member?.phone_number ?? null,
    p_description: data.description,
    p_amount: data.amount,
    p_payment_method: data.payment_method,
    p_payment_date: data.payment_date || todayIso(),
    p_notes: data.notes,
  });

  if (regError) {
    return {
      ok: false,
      error: `${regError.message} — run migration 005 (register_receipt) in the SQL editor if this persists.`,
    };
  }

  const receipt = (Array.isArray(rows) ? rows[0] : rows) as Receipt | undefined;
  if (!receipt) {
    return { ok: false, error: "Could not create the receipt." };
  }

  if (mode === "save_and_email") {
    if (!receipt.payer_email) {
      return {
        ok: true,
        receiptId: receipt.id,
        receiptNumber: receipt.receipt_number,
        emailError: "Receipt saved, but no payer email was provided — add one to email it.",
      };
    }
    const result = await emailReceipt(receipt, settings);
    if (!result.ok) {
      return {
        ok: true,
        receiptId: receipt.id,
        receiptNumber: receipt.receipt_number,
        emailError: result.error,
      };
    }
  }

  await logAudit(supabase, {
    action: "receipt.create",
    targetType: "receipt",
    targetId: receipt.id,
    details: `${receipt.receipt_number} (${receipt.payer_name})`,
  });

  revalidatePath("/receipts");
  return { ok: true, receiptId: receipt.id, receiptNumber: receipt.receipt_number };
}

/**
 * Deletes a receipt. Super admins delete directly; other admins file a
 * deletion request instead.
 */
export async function deleteReceipt(id: string): Promise<ReceiptActionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const { data: receipt } = await supabase
    .from("receipts")
    .select("receipt_number, payer_name")
    .eq("id", id)
    .maybeSingle();
  if (!receipt) return { ok: false, error: "Receipt not found." };

  const admin = await getCurrentAdmin();
  if (!isSuperAdmin(admin)) {
    const result = await requestDeletion({
      requestType: "receipt",
      targetId: id,
      targetLabel: `${receipt.receipt_number} (${receipt.payer_name})`,
    });
    if (!result.ok) return { ok: false, error: result.error };
    return { ok: true, requested: true };
  }

  const { error } = await supabase.from("receipts").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };

  await logAudit(supabase, {
    action: "receipt.delete",
    targetType: "receipt",
    targetId: id,
    details: `${receipt.receipt_number} (${receipt.payer_name})`,
  });

  revalidatePath("/receipts");
  return { ok: true };
}

/**
 * Regenerates and re-emails a receipt.
 */
export async function resendReceiptEmail(id: string): Promise<ReceiptActionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const { data: receipt } = await supabase
    .from("receipts")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!receipt) return { ok: false, error: "Receipt not found." };

  const settings = await getSettings();
  const result = await emailReceipt(receipt as Receipt, settings);
  if (!result.ok) return { ok: false, error: result.error };

  await logAudit(supabase, {
    action: "receipt.email",
    targetType: "receipt",
    targetId: id,
    details: receipt.receipt_number,
  });

  revalidatePath("/receipts");
  return { ok: true };
}
