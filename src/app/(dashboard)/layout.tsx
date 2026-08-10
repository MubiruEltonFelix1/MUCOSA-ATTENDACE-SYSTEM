import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { AppSidebar } from "@/components/app-sidebar";
import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import { Card, CardContent } from "@/components/ui/card";
import type { Admin } from "@/lib/types";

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

  // Administrator profile (name + role shown in the sidebar).
  const { data: adminRow } = await supabase
    .from("admins")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  const admin = (adminRow as Admin | null) ?? null;

  // Deactivated admins can sign in but are blocked from the app.
  if (admin && !admin.is_active) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <Card className="max-w-sm">
          <CardContent className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <ShieldAlert className="size-10 text-destructive" />
            <h1 className="text-lg font-semibold">Account deactivated</h1>
            <p className="text-sm text-muted-foreground">
              Your administrator account has been deactivated. Please contact
              the super administrator.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const adminName = admin?.name ?? user.email?.split("@")[0] ?? "Administrator";
  const adminRole = admin?.role ?? "admin";

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <AppSidebar
        associationName={settings.association_name}
        logoUrl={settings.logo_url}
        adminName={adminName}
        adminEmail={user.email ?? ""}
        adminRole={adminRole}
      />
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
