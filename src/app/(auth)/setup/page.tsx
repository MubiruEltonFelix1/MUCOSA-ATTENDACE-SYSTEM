import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { SetupForm } from "./setup-form";

export const metadata = {
  title: "Set up your account",
};

// Re-evaluated per request: once an admin exists, this page must redirect
// to /login immediately — never a stale static render.
export const dynamic = "force-dynamic";

export default async function SetupPage() {
  let hasAdmins = true;
  try {
    const admin = createAdminClient();
    const { count } = await admin
      .from("admins")
      .select("id", { count: "exact", head: true });
    hasAdmins = (count ?? 0) > 0;
  } catch {
    // Supabase not configured — let the form surface the configuration error.
    hasAdmins = false;
  }

  if (hasAdmins) {
    redirect("/login");
  }

  return <SetupForm />;
}
