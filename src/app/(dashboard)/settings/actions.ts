"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { settingsSchema, validate } from "@/lib/validators";
import { membershipYear } from "@/lib/membership-id";
import { getSettings } from "@/lib/settings";
import { emailMembershipCard } from "@/lib/member-card";
import { getCurrentAdmin, isSuperAdmin } from "@/lib/admins";
import { logAudit } from "@/lib/audit";
import type { Member } from "@/lib/types";

export interface SettingsResult {
  ok: boolean;
  error?: string;
}

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function updateSettings(input: {
  association_name: string;
  membership_fee: number;
  email_signature: string | null;
  card_template: "modern" | "classic";
  accent_color: string;
  logo_url: string | null;
  signature_url: string | null;
  signatory_name: string | null;
  signatory_title: string;
  currency: string;
  membership_id_prefix: string;
  receipt_prefix: string;
}): Promise<SettingsResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const parsed = validate(
    settingsSchema,
    {
      association_name: input.association_name,
      membership_fee: input.membership_fee,
      email_signature: input.email_signature,
      card_template: input.card_template,
      accent_color: input.accent_color,
      signatory_name: input.signatory_name,
      signatory_title: input.signatory_title,
      currency: input.currency,
      membership_id_prefix: input.membership_id_prefix,
      receipt_prefix: input.receipt_prefix,
    }
  );
  if (!parsed.ok) {
    return { ok: false, error: parsed.issues[0]?.message ?? "Invalid input." };
  }

  const { error } = await supabase
    .from("settings")
    .upsert(
      {
        id: 1,
        association_name: parsed.data.association_name,
        membership_fee: parsed.data.membership_fee,
        email_signature: parsed.data.email_signature,
        card_template: parsed.data.card_template,
        accent_color: parsed.data.accent_color,
        signatory_name: parsed.data.signatory_name,
        signatory_title: parsed.data.signatory_title,
        currency: parsed.data.currency,
        membership_id_prefix: parsed.data.membership_id_prefix,
        receipt_prefix: parsed.data.receipt_prefix,
        logo_url: input.logo_url,
        signature_url: input.signature_url,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );

  if (error) return { ok: false, error: error.message };

  await logAudit(supabase, {
    action: "settings.update",
    details: "Association settings changed",
  });

  revalidatePath("/");
  return { ok: true };
}

/**
 * Testing helper: deletes every member and every receipt (email history
 * cascades), clears pending deletion requests, and resets both numbering
 * sequences back to 0001. For pre-launch testing only — guarded in the UI
 * by a typed confirmation.
 */
export async function resetAllTestData(): Promise<SettingsResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const admin = await getCurrentAdmin();
  if (!isSuperAdmin(admin)) {
    return { ok: false, error: "Only the super admin can reset test data." };
  }

  const { error: delReceipts } = await supabase
    .from("receipts")
    .delete()
    .gte("created_at", "1970-01-01T00:00:00Z");
  if (delReceipts) return { ok: false, error: delReceipts.message };

  const { error: delError } = await supabase
    .from("members")
    .delete()
    .gte("created_at", "1970-01-01T00:00:00Z");
  if (delError) return { ok: false, error: delError.message };

  const { error: delRequests } = await supabase
    .from("delete_requests")
    .delete()
    .gte("created_at", "1970-01-01T00:00:00Z");
  if (delRequests) return { ok: false, error: delRequests.message };

  const { error: rpcError } = await supabase.rpc("reset_membership_counters");
  if (rpcError) {
    return {
      ok: false,
      error: `${rpcError.message} — run migration 004 (reset_membership_counters) in the SQL editor.`,
    };
  }

  const { error: rpc2Error } = await supabase.rpc("reset_receipt_counters");
  if (rpc2Error) {
    return {
      ok: false,
      error: `${rpc2Error.message} — run migration 010 (reset_receipt_counters) in the SQL editor.`,
    };
  }

  await logAudit(supabase, {
    action: "test_data.reset",
    details: "All members, receipts and pending requests deleted; counters reset",
  });

  revalidatePath("/");
  return { ok: true };
}

export interface SeedResult {
  ok: boolean;
  error?: string;
  created?: number;
  emailErrors?: string[];
}

const SAMPLE_MEMBERS = [
  { full_name: "Aine Grace", registration_number: "2023/BCS/0001", phone_number: "+256 700 100 001" },
  { full_name: "Okello John", registration_number: "2023/BCS/0002", phone_number: "+256 700 100 002" },
  { full_name: "Namugga Esther", registration_number: "2023/BCS/0003", phone_number: "+256 700 100 003" },
];

/**
 * Testing helper: creates three sample members (using the admin's own email
 * so the membership-card emails land in the admin's inbox) and emails their
 * cards — a one-click test of the whole pipeline.
 */
export async function seedSampleMembers(): Promise<SeedResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  if (!user.email) return { ok: false, error: "No email address on this account." };

  const settings = await getSettings();
  const year = membershipYear();
  const today = todayIso();

  const emailErrors: string[] = [];
  let created = 0;

  for (const sample of SAMPLE_MEMBERS) {
    const { data: rows, error } = await supabase.rpc("register_member", {
      p_prefix: settings.membership_id_prefix,
      p_full_name: sample.full_name,
      p_registration_number: sample.registration_number,
      p_email: user.email,
      p_phone_number: sample.phone_number,
      p_payment_date: today,
      p_membership_year: year,
      p_status: "active",
    });

    if (error) {
      emailErrors.push(`${sample.full_name}: ${error.message}`);
      continue;
    }

    const member = (Array.isArray(rows) ? rows[0] : rows) as Member | undefined;
    if (!member) continue;
    created++;

    const emailResult = await emailMembershipCard(member, settings);
    if (!emailResult.ok) {
      emailErrors.push(`${member.membership_id}: ${emailResult.error}`);
    }
  }

  await logAudit(supabase, {
    action: "test_data.seed",
    details: `Created ${created} sample member(s)`,
  });

  revalidatePath("/");

  if (created === 0) {
    return {
      ok: false,
      error: emailErrors[0] ?? "Could not create sample members.",
      emailErrors,
    };
  }
  return { ok: true, created, emailErrors };
}
