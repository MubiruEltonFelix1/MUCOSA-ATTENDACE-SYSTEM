import { redirect } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";

export default async function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient();

  // Session + settings are independent — fetch them concurrently.
  const [{ data: { user } }, settings] = await Promise.all([
    supabase.auth.getUser(),
    getSettings(),
  ]);

  if (!user) {
    redirect("/login");
  }

  // Administrator profile (name shown in the sidebar).
  const { data: adminRow } = await supabase
    .from("admins")
    .select("name")
    .eq("id", user.id)
    .maybeSingle();

  const adminName = adminRow?.name ?? user.email?.split("@")[0] ?? "Administrator";

  return (
    <div className="flex min-h-screen">
      <AppSidebar
        associationName={settings.association_name}
        logoUrl={settings.logo_url}
        adminName={adminName}
        adminEmail={user.email ?? ""}
      />
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
