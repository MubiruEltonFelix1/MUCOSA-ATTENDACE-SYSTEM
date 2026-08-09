import { createClient } from "@/lib/supabase/server";
import type { Admin } from "@/lib/types";

/**
 * The currently signed-in administrator's profile (from the admins table).
 */
export async function getCurrentAdmin(): Promise<Admin | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("admins")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  return (data as Admin | null) ?? null;
}

export function isSuperAdmin(admin: Admin | null): boolean {
  return admin?.role === "super_admin" && admin.is_active;
}
