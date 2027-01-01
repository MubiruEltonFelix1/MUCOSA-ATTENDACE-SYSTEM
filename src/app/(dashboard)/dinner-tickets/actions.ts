"use server";
import { revalidatePath } from "next/cache";
import { getSettings } from "@/lib/settings";
import { buildReceiptData } from "@/lib/receipts/receipt-issue";
import { generateReceiptFiles } from "@/lib/receipts/generate";
import type { Receipt } from "@/lib/types";
import { renderDinnerTicket } from "@/lib/email/dinner-ticket-pdf";
import { randomUUID } from "node:crypto";
import { sendDinnerMail, type DinnerMail } from "@/lib/email/dinner";
import { sendInvitation } from "@/lib/email/dinner-invitation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getCurrentAdmin, isSuperAdmin } from "@/lib/admins";
import { dinnerTypes, dinnerToken, dinnerPrefix, uuidPattern, type DinnerTicket, type DinnerType, type DinnerScan, type DinnerPrintBatch, type DinnerSaleInput } from "@/lib/dinner";
import { generateQrDataUri } from "@/lib/qr";
const unavailable = "Dinner database not available. Ask the super administrator to apply migration 017.";
export async function listDinnerTickets(): Promise<{ tickets: DinnerTicket[]; error?: string }> {
  if (!isSuperAdmin(await getCurrentAdmin())) return { tickets: [], error: "Not authorized." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dinner_list");
  return error ? { tickets: [], error: unavailable } : { tickets: (data ?? []) as DinnerTicket[] };
}
export async function issueDinnerTicket(input:DinnerSaleInput) {
  if (!isSuperAdmin(await getCurrentAdmin())) return { error: "Not authorized." };
  if(!input||typeof input!=="object")return {error:"Invalid sale."};
  const {type,guests,confirmed,requestId,payerName,payerEmail,payerPhone,method,transaction,existingReceipt}=input;
  const validEmail=(s:unknown)=>typeof s==="string"&&s.length<=254&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.trim());
  if (!confirmed || typeof requestId!=="string"||!uuidPattern.test(requestId)||!Object.hasOwn(dinnerTypes,type)||!Array.isArray(guests)||guests.length!==dinnerTypes[type].seats||guests.some(g=>!g||typeof g.name!=="string"||g.name.trim().length<2||g.name.length>100||typeof g.ref!=="string"||g.ref.trim().length<2||g.ref.length>60||!validEmail(g.email))) return {error:"Confirm payment and enter all guest details."};
  if(existingReceipt!==undefined&&(typeof existingReceipt!=="string"||existingReceipt.length>100))return {error:"Invalid existing receipt."};
  if(!existingReceipt?.trim()&&(typeof payerName!=="string"||payerName.trim().length<2||payerName.length>120||!validEmail(payerEmail)||typeof payerPhone!=="string"||payerPhone.length>24||!["cash","mobile_money","bank_transfer"].includes(method)||typeof transaction!=="string"||transaction.length>100||(method!=="cash"&&transaction.trim().length<3)))return {error:"Enter the purchaser and confirmed payment details."};
  const supabase=await createClient();
  const {data,error}=existingReceipt?.trim()?await supabase.rpc("dinner_link_receipt",{p_receipt:existingReceipt.trim(),p_type:type,p_guests:guests}):await supabase.rpc("dinner_sell",{p_request:requestId,p_type:type,p_payer_name:payerName,p_payer_email:payerEmail,p_payer_phone:payerPhone,p_method:method,p_transaction:transaction,p_guests:guests});
  if(error)return {error:error.code==="P0001"?error.message:unavailable};
  revalidatePath("/receipts");revalidatePath("/dinner-tickets");
  try{const mail=await sendDinnerEmails(String(data));return {ok:true,emailSent:mail.sent??0,emailFailed:mail.failed??0,emailError:mail.error};}
  catch{return {ok:true,emailSent:0,emailFailed:1,emailError:"Ticket saved. Retry pending emails."};}
}
export async function collectDinnerPhysical(ticketId:string){
  if(!isSuperAdmin(await getCurrentAdmin())||typeof ticketId!=="string"||!uuidPattern.test(ticketId))return {error:"Not authorized."};
  const {error}=await (await createClient()).rpc("dinner_collect_physical",{p_ticket:ticketId});
  return error?{error:error.code==="P0001"?error.message:unavailable}:{ok:true};
}
export async function downloadDinnerTicketPdf(ticketId:string,guestId:string){
  if(!isSuperAdmin(await getCurrentAdmin())||!uuidPattern.test(ticketId)||!uuidPattern.test(guestId))return {error:"Not authorized."};
  const {tickets,error}=await listDinnerTickets();const ticket=tickets.find(t=>t.id===ticketId&&!t.revoked_at);const guest=ticket?.guests.find(g=>g.id===guestId);
  if(error||!ticket||!guest)return {error:"Active ticket not found."};
  const qr=await generateQrDataUri(dinnerPrefix+guest.scan_token);
  const pdf=await renderDinnerTicket({guestName:guest.guest_name,ticketNumber:ticket.print_number??ticket.receipt_number,ticketType:dinnerTypes[ticket.ticket_type].label,guestIndex:guest.guest_index,qrDataUri:qr,...(guest.table_number&&guest.seat_number?{table:guest.table_number,seat:guest.seat_number}:{}),bookingShortId:ticket.booking_short_id,...(ticket.booking_pile_id?{bookingPileId:ticket.booking_pile_id}:{})});
  return {pdf:Buffer.from(pdf).toString("base64")};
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
  let consolidated=false;
  for(const guest of [null,...ticket.guests.filter(g=>!g.email_sent_at&&g.guest_email)]){
    if(!guest&&ticket.booking_email_sent_at)continue;
    if(guest&&consolidated&&guest.guest_email?.trim().toLowerCase()===ticket.booking_email?.trim().toLowerCase())continue;
    if(guest&&!ticket.booking_email_sent_at&&!consolidated&&guest.guest_email?.trim().toLowerCase()===ticket.booking_email?.trim().toLowerCase())continue;
    const attempt=randomUUID(), guestId=guest?.id??null;
    const {data,error:claimError}=await supabase.rpc("dinner_email_claim",{p_ticket:ticketId,p_guest:guestId,p_attempt:attempt});
    if(claimError){failed++;continue;}
    if(!data)continue;
    let delivered=false;
    try{
      const mail=data as DinnerMail;
      mail.booking_short_id=ticket.booking_short_id;
      if(ticket.booking_pile_id)mail.booking_pile_id=ticket.booking_pile_id;
      if(!guest){
        const {data:receipt,error:receiptError}=await supabase.from("receipts").select("*").eq("id",ticket.receipt_id).single();
        if(receiptError||!receipt)throw new Error("Receipt unavailable.");
        const settings=await getSettings();
        const receiptData=await buildReceiptData(receipt as Receipt,settings);
        const {pdf}=await generateReceiptFiles(receiptData);
        mail.receipt_number=ticket.receipt_number;
        mail.receipt_pdf=Buffer.from(pdf);
      }
      if(!guest)await sendInvitation({id:ticket.id,email:mail.email,ticket_type:ticket.ticket_type,print_number:ticket.print_number??ticket.receipt_number,booking_pile_id:ticket.booking_pile_id,booking_short_id:ticket.booking_short_id,guests:ticket.guests,receipt_number:ticket.receipt_number,receipt_pdf:mail.receipt_pdf!});
      else await sendDinnerMail(mail,"dinner2027/"+guestId+"/guest");
      delivered=true;}catch{}
    const {error:resultError}=await supabase.rpc("dinner_email_result",{p_ticket:ticketId,p_guest:guestId,p_attempt:attempt,p_sent:delivered});
    if(delivered&&!resultError){
      sent++;
      if(!guest){const {error:markError}=await createAdminClient().rpc("dinner_invitation_mark_guests",{p_ticket:ticket.id});if(markError)failed++;else consolidated=true;}
    }else failed++;
  }
  return {sent,failed};
}
export async function sendDinnerTestEmail(email:string){
  if(!isSuperAdmin(await getCurrentAdmin()))return {error:"Not authorized."};
  if(typeof email!=="string"||email.length>254||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()))return {error:"Enter a valid email."};
  try{await sendInvitation({id:randomUUID(),email:email.trim(),ticket_type:"single",print_number:"TEST-ONLY",booking_short_id:"TEST-ONLY",booking_pile_id:"AB2-URFS-1 (SAMPLE)",guests:[{guest_name:"Sample guest",guest_index:1,scan_token:randomUUID()}]},false,true);return {ok:true};}
  catch{return {error:"Test email was not accepted. Check Resend and EMAIL_FROM settings."};}
}


