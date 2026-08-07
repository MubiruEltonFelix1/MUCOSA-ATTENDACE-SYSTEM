import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { LoginForm } from "./login-form";

// Re-evaluated per request: the "no admin yet" check must not be baked
// into a static page at build time.
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  // Show a "create your account" path on the login screen only while
  // no administrator exists yet.
  let canSetup = false;
  try {
    const admin = createAdminClient();
    const { count } = await admin
      .from("admins")
      .select("id", { count: "exact", head: true });
    canSetup = (count ?? 0) === 0;
  } catch {
    // Supabase not configured yet — render the form anyway; it will
    // show a clear configuration error on submit.
  }

  if (canSetup) {
    redirect("/setup");
  }

  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
