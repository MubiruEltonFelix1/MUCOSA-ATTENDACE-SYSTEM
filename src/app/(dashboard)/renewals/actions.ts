"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";

export interface RenewalResult {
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

/**
 * Renews a single member for the given membership year (payment date =
 * today, status = active). Their membership ID never changes.
 */
export async function renewMember(id: string, year: number): Promise<RenewalResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const { data: member } = await supabase
    .from("members")
    .select("id, full_name, membership_id, membership_year")
    .eq("id", id)
    .maybeSingle();
  if (!member) return { ok: false, error: "Member not found." };
  if (member.membership_year >= year) {
    return { ok: false, error: `${member.membership_id} is already renewed for ${member.membership_year}.` };
  }

  const { error } = await supabase
    .from("members")
    .update({
      membership_year: year,
      payment_date: todayIso(),
      status: "active",
    })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };

  await logAudit(supabase, {
    action: "member.renew",
    targetType: "member",
    targetId: id,
    details: `${member.membership_id} → membership year ${year}`,
  });

  revalidatePath("/renewals");
  revalidatePath("/dashboard");
  revalidatePath("/members");
  return { ok: true };
}

/**
 * Renews every member whose membership year is older than the target year.
 */
export async function renewAllMembers(year: number): Promise<RenewalResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const { count } = await supabase
    .from("members")
    .select("id", { count: "exact", head: true })
    .lt("membership_year", year);
  const due = count ?? 0;
  if (due === 0) return { ok: false, error: "No members are due for renewal." };

  const { error } = await supabase
    .from("members")
    .update({
      membership_year: year,
      payment_date: todayIso(),
      status: "active",
    })
    .lt("membership_year", year);
  if (error) return { ok: false, error: error.message };

  await logAudit(supabase, {
    action: "member.renew_all",
    details: `Renewed ${due} member(s) for membership year ${year}`,
  });

  revalidatePath("/renewals");
  revalidatePath("/dashboard");
  revalidatePath("/members");
  return { ok: true };
}
