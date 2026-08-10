"use server";

import { createClient } from "@/lib/supabase/server";

export interface ScannedCardResult {
  ok: boolean;
  error?: string;
  valid?: boolean;
  status?: string;
  full_name?: string | null;
  registration_number?: string | null;
  membership_id?: string | null;
  payment_date?: string | null;
  verify_code?: string | null;
}

/**
 * Extracts the membership ID from a scanned value. Cards encode the full
 * verify URL; a bare ID also works.
 */
function parseMembershipId(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/\/verify\/([A-Za-z0-9-]+)/);
  return match ? match[1] : trimmed;
}

/**
 * Verifies a scanned membership card with the FULL record (admins only —
 * the underlying verify_membership function refuses anonymous calls).
 */
export async function verifyScannedCard(raw: string): Promise<ScannedCardResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const id = parseMembershipId(raw);
  if (!id) return { ok: false, error: "Could not read a membership ID from the scan." };

  const { data, error } = await supabase.rpc("verify_membership", {
    p_membership_id: id,
  });
  if (error) return { ok: false, error: error.message };

  const row = data?.[0] as Omit<ScannedCardResult, "ok"> | undefined;
  if (!row) return { ok: false, error: "No record returned for that code." };

  return { ok: true, ...row };
}
