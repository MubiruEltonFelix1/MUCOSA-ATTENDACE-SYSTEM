"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { setupSchema } from "@/lib/validators";
import { getCurrentAdmin, isSuperAdmin } from "@/lib/admins";
import { logAudit } from "@/lib/audit";
import type { DeleteRequest } from "@/lib/types";

export interface AdminActionResult {
  ok: boolean;
  error?: string;
}

function superOnly(current: Awaited<ReturnType<typeof getCurrentAdmin>>): string | null {
  return isSuperAdmin(current) ? null : "Only the super admin can do this.";
}

/**
 * Creates a new administrator account (regular 'admin' role).
 */
export async function createAdmin(input: {
  name: string;
  email: string;
  password: string;
}): Promise<AdminActionResult> {
  const supabase = await createClient();
  const current = await getCurrentAdmin();
  const denied = superOnly(current);
  if (denied) return { ok: false, error: denied };

  const parsed = setupSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const admin = createAdminClient();
  const { data: userData, error: createError } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { name: parsed.data.name },
  });
  if (createError || !userData.user) {
    return { ok: false, error: createError?.message ?? "Failed to create the account." };
  }

  const { error: insertError } = await admin.from("admins").insert({
    id: userData.user.id,
    name: parsed.data.name,
    email: parsed.data.email,
    role: "admin",
    is_active: true,
  });
  if (insertError) {
    await admin.auth.admin.deleteUser(userData.user.id);
    return { ok: false, error: insertError.message };
  }

  await logAudit(supabase, {
    action: "admin.create",
    targetType: "admin",
    targetId: userData.user.id,
    details: parsed.data.email,
  });

  revalidatePath("/admins");
  return { ok: true };
}

/**
 * Promotes/demotes an administrator. The super admin can never be the
 * last one left.
 */
export async function updateAdminRole(
  id: string,
  role: "super_admin" | "admin"
): Promise<AdminActionResult> {
  const supabase = await createClient();
  const current = await getCurrentAdmin();
  const denied = superOnly(current);
  if (denied) return { ok: false, error: denied };
  if (current?.id === id) {
    return { ok: false, error: "You cannot change your own role." };
  }

  if (role === "admin") {
    const { count } = await supabase
      .from("admins")
      .select("id", { count: "exact", head: true })
      .eq("role", "super_admin");
    if ((count ?? 0) <= 1) {
      return { ok: false, error: "At least one super admin must remain." };
    }
  }

  const admin = createAdminClient();
  const { error } = await admin.from("admins").update({ role }).eq("id", id);
  if (error) return { ok: false, error: error.message };

  await logAudit(supabase, {
    action: "admin.role",
    targetType: "admin",
    targetId: id,
    details: `role → ${role}`,
  });

  revalidatePath("/admins");
  return { ok: true };
}

/**
 * Activates/deactivates an administrator. A deactivated admin cannot use
 * the app (checked in the dashboard layout).
 */
export async function toggleAdminActive(
  id: string,
  active: boolean
): Promise<AdminActionResult> {
  const supabase = await createClient();
  const current = await getCurrentAdmin();
  const denied = superOnly(current);
  if (denied) return { ok: false, error: denied };
  if (current?.id === id) {
    return { ok: false, error: "You cannot deactivate your own account." };
  }

  const admin = createAdminClient();
  const { error } = await admin.from("admins").update({ is_active: active }).eq("id", id);
  if (error) return { ok: false, error: error.message };

  await logAudit(supabase, {
    action: active ? "admin.activate" : "admin.deactivate",
    targetType: "admin",
    targetId: id,
  });

  revalidatePath("/admins");
  return { ok: true };
}

/**
 * Removes an administrator (auth user + admins row).
 */
export async function removeAdmin(id: string): Promise<AdminActionResult> {
  const supabase = await createClient();
  const current = await getCurrentAdmin();
  const denied = superOnly(current);
  if (denied) return { ok: false, error: denied };
  if (current?.id === id) {
    return { ok: false, error: "You cannot remove your own account." };
  }

  const admin = createAdminClient();
  const { data: target } = await admin.from("admins").select("email, role").eq("id", id).maybeSingle();
  if (!target) return { ok: false, error: "Administrator not found." };
  if (target.role === "super_admin") {
    const { count } = await admin
      .from("admins")
      .select("id", { count: "exact", head: true })
      .eq("role", "super_admin");
    if ((count ?? 0) <= 1) {
      return { ok: false, error: "At least one super admin must remain." };
    }
  }

  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) return { ok: false, error: error.message };

  await logAudit(supabase, {
    action: "admin.remove",
    targetType: "admin",
    targetId: id,
    details: target.email,
  });

  revalidatePath("/admins");
  return { ok: true };
}

/**
 * Approves (and performs) or rejects a deletion request.
 */
export async function resolveDeleteRequest(
  requestId: string,
  approve: boolean
): Promise<AdminActionResult> {
  const supabase = await createClient();
  const current = await getCurrentAdmin();
  const denied = superOnly(current);
  if (denied) return { ok: false, error: denied };

  const { data: req } = await supabase
    .from("delete_requests")
    .select("*")
    .eq("id", requestId)
    .maybeSingle();
  const request = req as DeleteRequest | null;
  if (!request) return { ok: false, error: "Request not found." };
  if (request.status !== "pending") {
    return { ok: false, error: "This request has already been resolved." };
  }

  if (approve) {
    const table = request.request_type === "member" ? "members" : "receipts";
    const { error } = await supabase.from(table).delete().eq("id", request.target_id);
    if (error) return { ok: false, error: error.message };

    await supabase
      .from("delete_requests")
      .update({
        status: "approved",
        resolved_at: new Date().toISOString(),
        resolved_by: current?.id ?? null,
      })
      .eq("id", requestId);

    await logAudit(supabase, {
      action: `delete_request.approve.${request.request_type}`,
      targetType: request.request_type,
      targetId: request.target_id,
      details: request.target_label,
    });
  } else {
    await supabase
      .from("delete_requests")
      .update({
        status: "rejected",
        resolved_at: new Date().toISOString(),
        resolved_by: current?.id ?? null,
      })
      .eq("id", requestId);

    await logAudit(supabase, {
      action: "delete_request.reject",
      targetType: request.request_type,
      targetId: request.target_id,
      details: request.target_label,
    });
  }

  revalidatePath("/admins");
  revalidatePath("/dashboard");
  revalidatePath("/members");
  revalidatePath("/receipts");
  return { ok: true };
}
