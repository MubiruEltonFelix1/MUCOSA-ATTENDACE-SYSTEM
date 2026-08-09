import { createClient } from "@/lib/supabase/server";

/**
 * Files a deletion request on behalf of a non-super admin. The super admin
 * approves/rejects it from the /admins page. Idempotent per pending request.
 */
export async function requestDeletion(input: {
  requestType: "member" | "receipt";
  targetId: string;
  targetLabel: string;
}): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const { data: existing } = await supabase
    .from("delete_requests")
    .select("id")
    .eq("request_type", input.requestType)
    .eq("target_id", input.targetId)
    .eq("status", "pending")
    .maybeSingle();
  if (existing) return { ok: true };

  const { error } = await supabase.from("delete_requests").insert({
    request_type: input.requestType,
    target_id: input.targetId,
    target_label: input.targetLabel,
    requested_by: user.id,
  });
  if (error) return { ok: false, error: error.message };

  return { ok: true };
}
