/**
 * Audit logging. Every meaningful action is recorded and visible to the
 * super admin on the /audit page.
 */
import { createClient } from "@/lib/supabase/server";

interface AuditEntry {
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  details?: string | null;
}

/**
 * Records an audit entry using the request's session client.
 */
export async function logAudit(
  supabase: Awaited<ReturnType<typeof createClient>>,
  entry: AuditEntry
) {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    await supabase.from("audit_logs").insert({
      admin_id: user.id,
      admin_email: user.email ?? null,
      action: entry.action,
      target_type: entry.targetType ?? null,
      target_id: entry.targetId ?? null,
      details: entry.details ?? null,
    });
  } catch {
    // Audit logging must never break the underlying operation.
  }
}
