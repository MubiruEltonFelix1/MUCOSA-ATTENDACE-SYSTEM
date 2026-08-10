"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { memberSchema, memberUpdateSchema, validate } from "@/lib/validators";
import { membershipYear } from "@/lib/membership-id";
import { emailMembershipCard } from "@/lib/member-card";
import { getSettings } from "@/lib/settings";
import { getCurrentAdmin, isSuperAdmin } from "@/lib/admins";
import { logAudit } from "@/lib/audit";
import { requestDeletion } from "@/lib/delete-request";
import type { Member } from "@/lib/types";

export interface ActionResult {
  ok: boolean;
  error?: string;
  memberId?: string;
  membershipId?: string;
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

function isUniqueViolation(error: { message?: string; code?: string } | null): boolean {
  return error?.code === "23505";
}

/**
 * Registers a member. Automatically assigns payment date = today,
 * status = active, membership year = current year, and a unique
 * membership ID (COMP-YYYY-XXXX).
 */
export async function createMember(
  input: {
    full_name: string;
    registration_number: string;
    email: string;
    phone_number: string;
  },
  mode: "save" | "save_and_email"
): Promise<ActionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const parsed = validate(memberSchema, input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.issues[0]?.message ?? "Invalid input." };
  }
  const data = parsed.data;

  const year = membershipYear();
  const settings = await getSettings();

  // Single round trip: uniqueness check + ID allocation + insert.
  const { data: rows, error: regError } = await supabase.rpc("register_member", {
    p_prefix: settings.membership_id_prefix,
    p_full_name: data.full_name,
    p_registration_number: data.registration_number,
    p_email: data.email,
    p_phone_number: data.phone_number,
    p_payment_date: todayIso(),
    p_membership_year: year,
    p_status: "active",
  });

  if (regError) {
    return { ok: false, error: regError.message };
  }

  const member = (Array.isArray(rows) ? rows[0] : rows) as Member | undefined;
  if (!member) {
    return {
      ok: false,
      error: "Could not register the member. Check that migration 002 (register_member) has been run.",
    };
  }
  const membershipId = member.membership_id;

  if (mode === "save_and_email") {
    const emailResult = await emailMembershipCard(member, settings);
    if (!emailResult.ok) {
      return {
        ok: true,
        memberId: member.id,
        membershipId,
        emailError: emailResult.error,
      };
    }
  }

  revalidatePath("/dashboard");
  revalidatePath("/members");
  revalidatePath("/analytics");

  await logAudit(supabase, {
    action: "member.create",
    targetType: "member",
    targetId: member.id,
    details: `${member.full_name} (${member.membership_id})`,
  });

  return { ok: true, memberId: member.id, membershipId };
}

/**
 * Updates a member's details. Membership ID is immutable.
 */
export async function updateMember(
  id: string,
  input: {
    full_name: string;
    registration_number: string;
    email: string;
    phone_number: string;
    payment_date: string;
    status: "active" | "inactive";
    fee_exempt: boolean;
    fee_exempt_reason: string | null;
  }
): Promise<ActionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const parsed = validate(memberUpdateSchema, input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.issues[0]?.message ?? "Invalid input." };
  }
  const data = parsed.data;

  const { data: existing } = await supabase
    .from("members")
    .select("id")
    .ilike("registration_number", data.registration_number)
    .neq("id", id)
    .maybeSingle();
  if (existing) {
    return { ok: false, error: "A different member already has this registration number." };
  }

  const { error } = await supabase
    .from("members")
    .update({
      full_name: data.full_name,
      registration_number: data.registration_number,
      email: data.email,
      phone_number: data.phone_number,
      payment_date: data.payment_date,
      status: data.status,
      fee_exempt: data.fee_exempt,
      fee_exempt_reason: data.fee_exempt_reason,
    })
    .eq("id", id);

  if (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: "A member with this registration number already exists." };
    }
    return { ok: false, error: error.message };
  }

  await logAudit(supabase, {
    action: "member.update",
    targetType: "member",
    targetId: id,
    details: data.full_name,
  });

  revalidatePath("/dashboard");
  revalidatePath("/members");
  revalidatePath("/analytics");

  return { ok: true };
}

/**
 * Deletes a member (email history is removed via cascade). Super admins
 * delete directly; other admins file a deletion request instead.
 */
export async function deleteMember(id: string): Promise<ActionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const { data: member } = await supabase
    .from("members")
    .select("full_name, membership_id")
    .eq("id", id)
    .maybeSingle();
  if (!member) return { ok: false, error: "Member not found." };

  const admin = await getCurrentAdmin();
  if (!isSuperAdmin(admin)) {
    const result = await requestDeletion({
      requestType: "member",
      targetId: id,
      targetLabel: `${member.full_name} (${member.membership_id})`,
    });
    if (!result.ok) return { ok: false, error: result.error };
    return { ok: true, requested: true };
  }

  const { error } = await supabase.from("members").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };

  await logAudit(supabase, {
    action: "member.delete",
    targetType: "member",
    targetId: id,
    details: `${member.full_name} (${member.membership_id})`,
  });

  revalidatePath("/dashboard");
  revalidatePath("/members");
  revalidatePath("/analytics");

  return { ok: true };
}

/**
 * Regenerates the member's card and resends the email.
 */
export async function resendMemberEmail(id: string): Promise<ActionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const { data: member, error: fetchError } = await supabase
    .from("members")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (fetchError || !member) {
    return { ok: false, error: fetchError?.message ?? "Member not found." };
  }

  const settings = await getSettings();
  const result = await emailMembershipCard(member, settings);
  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  await logAudit(supabase, {
    action: "member.email",
    targetType: "member",
    targetId: id,
    details: member.membership_id,
  });

  revalidatePath("/dashboard");
  revalidatePath("/members");

  return { ok: true };
}
