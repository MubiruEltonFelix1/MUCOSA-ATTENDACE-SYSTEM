"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { settingsSchema, validate } from "@/lib/validators";

export interface SettingsResult {
  ok: boolean;
  error?: string;
}

export async function updateSettings(input: {
  association_name: string;
  membership_fee: number;
  email_signature: string | null;
  card_template: "modern" | "classic";
  accent_color: string;
  logo_url: string | null;
}): Promise<SettingsResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const parsed = validate(
    settingsSchema,
    {
      association_name: input.association_name,
      membership_fee: input.membership_fee,
      email_signature: input.email_signature,
      card_template: input.card_template,
      accent_color: input.accent_color,
    }
  );
  if (!parsed.ok) {
    return { ok: false, error: parsed.issues[0]?.message ?? "Invalid input." };
  }

  const { error } = await supabase
    .from("settings")
    .upsert(
      {
        id: 1,
        association_name: parsed.data.association_name,
        membership_fee: parsed.data.membership_fee,
        email_signature: parsed.data.email_signature,
        card_template: parsed.data.card_template,
        accent_color: parsed.data.accent_color,
        logo_url: input.logo_url,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );

  if (error) return { ok: false, error: error.message };

  revalidatePath("/");
  return { ok: true };
}
