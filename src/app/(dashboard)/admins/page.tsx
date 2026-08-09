import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentAdmin, isSuperAdmin } from "@/lib/admins";
import { PageHeader } from "@/components/page-header";
import { AdminManagement } from "@/components/admin-management";
import type { Admin, DeleteRequest } from "@/lib/types";

export const metadata = { title: "Administrators" };

export default async function AdminsPage() {
  const admin = await getCurrentAdmin();
  if (!isSuperAdmin(admin)) {
    redirect("/dashboard");
  }

  const supabase = await createClient();
  const [{ data: adminsData }, { data: requestsData }] = await Promise.all([
    supabase.from("admins").select("*").order("created_at", { ascending: true }),
    supabase
      .from("delete_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  return (
    <>
      <PageHeader
        title="Administrators"
        description="Manage who can use the system, and review deletion requests."
      />
      <AdminManagement
        admins={(adminsData ?? []) as Admin[]}
        requests={(requestsData ?? []) as DeleteRequest[]}
        currentAdminId={admin?.id ?? ""}
      />
    </>
  );
}
