"use server";
import { randomUUID } from "node:crypto";
import { sendDinnerMail, type DinnerMail } from "@/lib/email/dinner";
import { createClient } from "@/lib/supabase/server";
import { getCurrentAdmin, isSuperAdmin } from "@/lib/admins";
import { dinnerTypes, dinnerToken, dinnerPrefix, uuidPattern, type DinnerTicket, type DinnerType, type DinnerScan, type DinnerPrintBatch } from "@/lib/dinner";
import { generateQrDataUri } from "@/lib/qr";
const unavailable = "Dinner database not available. Ask the super administrator to apply migration 017.";
export async function listDinnerTickets(): Promise<{ tickets: DinnerTicket[]; error?: string }> {
  if (!isSuperAdmin(await getCurrentAdmin())) return { tickets: [], error: "Not authorized." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dinner_list");
  return error ? { tickets: [], error: unavailable } : { tickets: (data ?? []) as DinnerTicket[] };
}
export async function issueDinnerTicket(receipt: string, type: DinnerType, guests: {name:string;ref:string;email:string}[], confirmed: boolean, printNumber = "") {
  if (!isSuperAdmin(await getCurrentAdmin())) return { error: "Not authorized." };
  if (!confirmed || typeof receipt !== "string" || !receipt.trim() || receipt.length > 100 || !Object.hasOwn(dinnerTypes,type) || !Array.isArray(guests) || guests.length !== dinnerTypes[type].seats || guests.some(g => !g || typeof g.name !== "string" || typeof g.ref !== "string" || g.name.trim().length<2 || g.name.length>100 || g.ref.trim().length<2 || g.ref.length>60 || typeof g.email !== "string" || g.email.length>254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(g.email.trim()))) return { error: "Confirm payment and enter all required guest information." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dinner_issue_numbered", { p_receipt: receipt.trim(), p_type: type, p_guests: guests, p_number: printNumber.trim() || null });
  if (error) return { error: error.code === "P0001" ? error.message : unavailable };
  const mail=await sendDinnerEmails(String(data));
  return { ok: true, emailSent:mail.sent??0, emailFailed:mail.failed??0, emailError:mail.error };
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


export async function listDinnerPrintBatches(): Promise<{batches:DinnerPrintBatch[];error?:string}> {
  if (!isSuperAdmin(await getCurrentAdmin())) return {batches:[],error:"Not authorized."};
  const supabase=await createClient();
  const {data,error}=await supabase.rpc("dinner_print_inventory");
  return error?{batches:[],error:unavailable}:{batches:(data??[]) as DinnerPrintBatch[]};
}
export async function createDinnerPrintBatch(type:DinnerType,quantity:number){
  if(!isSuperAdmin(await getCurrentAdmin())||!Object.hasOwn(dinnerTypes,type)||!Number.isInteger(quantity)||quantity<1||quantity>80)return {error:"Choose a ticket type and quantity from 1 to 80."};
  const supabase=await createClient();const {error}=await supabase.rpc("dinner_print_batch",{p_type:type,p_quantity:quantity});
  return error?{error:error.code==="P0001"?error.message:unavailable}:{ok:true};
}
export async function voidDinnerPrintBatch(batch:string){
  if(!isSuperAdmin(await getCurrentAdmin())||!uuidPattern.test(batch))return {error:"Not authorized."};
  const supabase=await createClient();const {error}=await supabase.rpc("dinner_void_stock",{p_batch:batch});
  return error?{error:unavailable}:{ok:true};
}
export async function sendDinnerEmails(ticketId:string){
  if(!isSuperAdmin(await getCurrentAdmin())||!uuidPattern.test(ticketId))return {error:"Not authorized."};
  const {tickets,error}=await listDinnerTickets();const ticket=tickets.find(t=>t.id===ticketId&&!t.revoked_at);
  if(error||!ticket)return {error:"Active ticket not found."};
  const supabase=await createClient();
  let sent=0,failed=0;
  for(const guest of [null,...ticket.guests.filter(g=>!g.email_sent_at&&g.guest_email)]){
    if(!guest&&ticket.booking_email_sent_at)continue;
    const attempt=randomUUID(), guestId=guest?.id??null;
    const {data,error:claimError}=await supabase.rpc("dinner_email_claim",{p_ticket:ticketId,p_guest:guestId,p_attempt:attempt});
    if(claimError){failed++;continue;}
    if(!data)continue;
    let delivered=false;
    try{await sendDinnerMail(data as DinnerMail,"dinner2027/"+(guestId??ticketId)+(guestId?"/guest":"/payer"));delivered=true;}catch{}
    const {error:resultError}=await supabase.rpc("dinner_email_result",{p_ticket:ticketId,p_guest:guestId,p_attempt:attempt,p_sent:delivered});
    if(delivered&&!resultError)sent++;else failed++;
  }
  return {sent,failed};
}
export async function sendDinnerTestEmail(email:string){
  if(!isSuperAdmin(await getCurrentAdmin()))return {error:"Not authorized."};
  if(typeof email!=="string"||email.length>254||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()))return {error:"Enter a valid email."};
  try{await sendDinnerMail({email:email.trim(),ticket_type:"single",print_number:"TEST-ONLY",guest_name:"Sample guest",scan_token:randomUUID()},"dinner2027/test/"+randomUUID(),true);return {ok:true};}
  catch{return {error:"Test email was not accepted. Check Resend and EMAIL_FROM settings."};}
}
