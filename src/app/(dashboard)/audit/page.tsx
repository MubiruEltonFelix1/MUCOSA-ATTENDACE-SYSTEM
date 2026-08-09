import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentAdmin, isSuperAdmin } from "@/lib/admins";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";
import type { AuditLog } from "@/lib/types";

export const metadata = { title: "Audit log" };

const ACTION_LABELS: Record<string, string> = {
  "member.create": "Member registered",
  "member.update": "Member updated",
  "member.delete": "Member deleted",
  "member.email": "Card emailed",
  "receipt.create": "Receipt issued",
  "receipt.delete": "Receipt deleted",
  "receipt.email": "Receipt emailed",
  "settings.update": "Settings changed",
  "admin.create": "Admin created",
  "admin.role": "Role changed",
  "admin.activate": "Admin activated",
  "admin.deactivate": "Admin deactivated",
  "admin.remove": "Admin removed",
  "delete_request.approve.member": "Deletion approved (member)",
  "delete_request.approve.receipt": "Deletion approved (receipt)",
  "delete_request.reject": "Deletion request rejected",
  "test_data.reset": "Test data reset",
  "test_data.seed": "Sample members created",
};

export default async function AuditPage() {
  const admin = await getCurrentAdmin();
  if (!isSuperAdmin(admin)) {
    redirect("/dashboard");
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  const logs = (data ?? []) as AuditLog[];

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Every meaningful action taken by administrators — visible only to the super admin."
      />
      <Card>
        <CardContent className="p-0">
          {logs.length === 0 ? (
            <p className="px-4 py-12 text-center text-sm text-muted-foreground">
              No activity recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {logs.map((log) => (
                <div key={log.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {ACTION_LABELS[log.action] ?? log.action}
                      {log.details && (
                        <span className="ml-2 text-muted-foreground">— {log.details}</span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {log.admin_email ?? "Unknown admin"} · {formatDateTime(log.created_at)}
                    </p>
                  </div>
                  <Badge variant="outline" className="shrink-0 font-mono text-[10px] uppercase">
                    {log.action}
                  </Badge>
                </div>
              ))}
            </div>
          )}
          {logs.length === 100 && (
            <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
              Showing the most recent 100 entries.
            </p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
