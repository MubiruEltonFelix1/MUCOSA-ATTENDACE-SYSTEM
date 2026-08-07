"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { setupSchema } from "@/lib/validators";

export interface SetupResult {
  ok?: boolean;
  error?: string;
}

/**
 * Verifies the configured SUPABASE_SERVICE_ROLE_KEY without revealing it.
 * Returns a human-readable problem description, or null when the key looks
 * usable. The most common setup mistake is pasting the anon key here, which
 * makes Supabase reject admin calls with "User not allowed".
 */
function serviceRoleKeyIssue(): string | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

  if (!key) {
    return "SUPABASE_SERVICE_ROLE_KEY is not set in .env. Add it (Project Settings → API Keys → service_role).";
  }
  if (key.startsWith("sb_publishable_")) {
    return "SUPABASE_SERVICE_ROLE_KEY contains the anon (sb_publishable_) key. Use the service_role key instead.";
  }
  if (key.startsWith("sb_secret_")) {
    return null; // new-style service role key
  }
  if (key.includes("your-service-role-key") || key.includes("your-")) {
    return "SUPABASE_SERVICE_ROLE_KEY still contains the .env.example placeholder. Paste the real service_role key.";
  }
  if (key.startsWith("eyJ")) {
    try {
      const payload = JSON.parse(
        Buffer.from(key.split(".")[1] ?? "", "base64url").toString()
      );
      if (payload.role !== "service_role") {
        return `SUPABASE_SERVICE_ROLE_KEY decodes to role "${payload.role}", but the service_role key is required. You likely copied the anon key.`;
      }
    } catch {
      // Undecodable — let the Supabase API surface its own error.
    }
  }
  return null;
}

/**
 * Creates the very first administrator account. Only works while the
 * admins table is empty — once an admin exists, this is a no-op.
 */
export async function createFirstAdmin(input: {
  name: string;
  email: string;
  password: string;
}): Promise<SetupResult> {
  const parsed = setupSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const keyIssue = serviceRoleKeyIssue();
  if (keyIssue) {
    return { error: keyIssue };
  }

  const admin = createAdminClient();

  const { count } = await admin
    .from("admins")
    .select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) {
    return { error: "Setup has already been completed. Please sign in." };
  }

  const { data: userData, error: createError } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { name: parsed.data.name },
  });

  if (createError || !userData.user) {
    if (createError?.message === "User not allowed") {
      return {
        error:
          "Supabase rejected the request (\"User not allowed\"). SUPABASE_SERVICE_ROLE_KEY is missing or is the anon key — check Project Settings → API Keys → service_role.",
      };
    }
    return { error: createError?.message ?? "Failed to create the account." };
  }

  const { error: insertError } = await admin.from("admins").insert({
    id: userData.user.id,
    name: parsed.data.name,
    email: parsed.data.email,
  });

  if (insertError) {
    // Roll back the auth user so setup can be retried cleanly.
    await admin.auth.admin.deleteUser(userData.user.id);
    return { error: insertError.message };
  }

  return { ok: true };
}
