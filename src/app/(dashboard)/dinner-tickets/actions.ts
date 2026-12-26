"use server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentAdmin, isSuperAdmin } from "@/lib/admins";
import { dinnerTypes, dinnerToken, dinnerPrefix, uuidPattern, type DinnerTicket, type DinnerType, type DinnerScan } from "@/lib/dinner";
import { generateQrDataUri } from "@/lib/qr";
const unavailable = "Dinner database not available. Ask the super administrator to apply migration 017.";
export async function listDinnerTickets(): Promise<{ tickets: DinnerTicket[]; error?: string }> {
  if (!isSuperAdmin(await getCurrentAdmin())) return { tickets: [], error: "Not authorized." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dinner_list");
  return error ? { tickets: [], error: unavailable } : { tickets: (data ?? []) as DinnerTicket[] };
}
export async function issueDinnerTicket(receipt: string, type: DinnerType, guests: {name:string;ref:string}[], confirmed: boolean) {
  if (!isSuperAdmin(await getCurrentAdmin())) return { error: "Not authorized." };
  if (!confirmed || typeof receipt !== "string" || !receipt.trim() || receipt.length > 100 || !Object.hasOwn(dinnerTypes,type) || !Array.isArray(guests) || guests.length !== dinnerTypes[type].seats || guests.some(g => !g || typeof g.name !== "string" || typeof g.ref !== "string" || g.name.trim().length<2 || g.name.length>100 || g.ref.trim().length<2 || g.ref.length>60)) return { error: "Confirm payment and enter all required guest information." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("dinner_issue", { p_receipt: receipt.trim(), p_type: type, p_guests: guests });
  if (error) return { error: error.code === "P0001" ? error.message : unavailable };
  return { ok: true };
}
export async function dinnerQr(token: string) {
  if (!isSuperAdmin(await getCurrentAdmin()) || typeof token !== "string" || !uuidPattern.test(token)) return { error: "Not authorized." };
  const { tickets, error } = await listDinnerTickets();
  if (error || !tickets.some(t => !t.revoked_at && t.guests.some(g => g.scan_token === token))) return { error: "Active pass not found." };
  return { qr: await generateQrDataUri(dinnerPrefix + token) };
}
export async function scanDinnerTicket(raw: string, admit = false, identityConfirmed = false): Promise<{ result?: DinnerScan; error?: string }> {
  const admin = await getCurrentAdmin();
  if (!admin?.is_active) return { error: "Not authorized." };
  const token = typeof raw === "string" ? dinnerToken(raw) : null;
  if (!token) return { result: {status:"invalid"} };
  if (admit && identityConfirmed !== true) return { error:"Confirm identity before admission." };
  const supabase = await createClient();
  const { data,error } = await supabase.rpc("dinner_scan",{p_token:token,p_admit:admit === true,p_identity_confirmed:identityConfirmed === true});
  return error ? {error: unavailable} : {result:data as DinnerScan};
}
export async function revokeDinnerTicket(id: string) {
  if (!isSuperAdmin(await getCurrentAdmin()) || typeof id !== "string" || !uuidPattern.test(id)) return {error:"Not authorized."};
  const supabase = await createClient();
  const {error} = await supabase.rpc("dinner_revoke",{p_ticket:id});
  return error ? {error:error.code==="P0001"?error.message:unavailable} : {ok:true};
}
