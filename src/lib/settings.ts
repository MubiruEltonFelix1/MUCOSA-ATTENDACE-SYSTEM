import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { AppSettings } from "@/lib/types";

/**
 * Fetches the single settings row. Memoized per-request with React cache.
 * Returns a fallback object so the UI never crashes before settings exist.
 */
export const getSettings = cache(async (): Promise<AppSettings> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  return (data as AppSettings) ?? {
    id: 1,
    association_name: "Computing Association",
    logo_url: null,
    membership_fee: 0,
    email_signature: null,
    card_template: "modern",
    accent_color: "#2563eb",
    signature_url: null,
    signatory_name: null,
    signatory_title: "President",
    currency: "UGX",
    membership_id_prefix: "COMP",
    receipt_prefix: "RCPT",
    updated_at: new Date().toISOString(),
  };
});
