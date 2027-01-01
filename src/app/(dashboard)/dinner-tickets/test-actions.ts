"use server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getCurrentAdmin, isSuperAdmin } from "@/lib/admins";
import { dinnerTypes, uuidPattern, type DinnerType } from "@/lib/dinner";
import { sendInvitation } from "@/lib/email/dinner-invitation";
import { generateQrDataUri } from "@/lib/qr";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type SandboxGuest={id:string;guest_index:number;scan_token:string;table_number:number|null;seat_number:number|null;checked_in_at:string|null};
export type SandboxTicket={id:string;ticket_type:DinnerType;guest_count:number;email:string;created_at:string;guests:SandboxGuest[]};
type Result={ok?:boolean;error?:string};
const prefix="MUCOSA-DINNER-TEST-2027:";
async function actor(){const admin=await getCurrentAdmin();return isSuperAdmin(admin)?admin:null;}
async function getTickets(id:string){const {data,error}=await createAdminClient().rpc("dinner_sandbox_list",{p_actor:id});if(error)throw new Error("Sandbox unavailable.");return (data??[]) as SandboxTicket[];}
export async function listSandbox():Promise<{tickets:SandboxTicket[];error?:string}>{const admin=await actor();if(!admin)return {tickets:[],error:"Not authorized."};try{return {tickets:await getTickets(admin.id)};}catch{return {tickets:[],error:"Sandbox unavailable."};}}
export async function issueSandbox(type:DinnerType):Promise<Result>{
 const admin=await actor();if(!admin||!Object.hasOwn(dinnerTypes,type))return {error:"Not authorized or invalid ticket type."};
 const {data:{user}}=await (await createClient()).auth.getUser();if(!user?.email||user.id!==admin.id)return {error:"Verified account email required."};
 const {error}=await createAdminClient().rpc("dinner_sandbox_issue",{p_actor:admin.id,p_type:type,p_email:user.email});
 return error?{error:error.message}:{ok:true};
}
export async function reserveSandbox(ticket:string,table:number,seats:number[]):Promise<Result>{
 const admin=await actor();if(!admin||!uuidPattern.test(ticket)||!Number.isInteger(table)||!Array.isArray(seats)||seats.length>8||seats.some(s=>!Number.isInteger(s)))return {error:"Invalid test reservation."};
 const {error}=await createAdminClient().rpc("dinner_sandbox_reserve",{p_actor:admin.id,p_ticket:ticket,p_table:table,p_seats:seats});return error?{error:error.message}:{ok:true};
}
export async function scanSandbox(raw:string,admit:boolean):Promise<Result&{status?:string}>{
 const admin=await actor();if(!admin||typeof raw!=="string"||!raw.startsWith(prefix)||!uuidPattern.test(raw.slice(prefix.length)))return {error:"Only sandbox QR passes are accepted."};
 const {data,error}=await createAdminClient().rpc("dinner_sandbox_scan",{p_actor:admin.id,p_token:raw.slice(prefix.length),p_admit:admit===true});return error?{error:error.message}:{ok:true,status:String(data)};
}
export async function sandboxQr(ticket:string,guest:string):Promise<Result&{qr?:string;payload?:string}>{
 const admin=await actor();if(!admin||!uuidPattern.test(ticket)||!uuidPattern.test(guest))return {error:"Not authorized."};
 try{const t=(await getTickets(admin.id)).find(x=>x.id===ticket);const g=t?.guests.find(x=>x.id===guest);if(!g)return {error:"Test pass not found."};const payload=prefix+g.scan_token;return {ok:true,payload,qr:await generateQrDataUri(payload)};}catch{return {error:"Could not generate QR."};}
}
async function sampleReceipt(id:string){
 const pdf=await PDFDocument.create();pdf.setCreationDate(new Date("2027-01-01T00:00:00Z"));pdf.setModificationDate(new Date("2027-01-01T00:00:00Z"));const page=pdf.addPage([420,300]);const font=await pdf.embedFont(StandardFonts.HelveticaBold);
 page.drawText("MUCOSA DINNER 2027",{x:28,y:254,size:18,font,color:rgb(.02,.23,.17)});
 page.drawText("TEST RECEIPT - NO PAYMENT",{x:28,y:211,size:19,font,color:rgb(.55,.12,.11)});
 page.drawText(id,{x:28,y:175,size:12,font});page.drawText("Design sample only. Not a financial record.",{x:28,y:140,size:12,font});return Buffer.from(await pdf.save());
}
export async function emailSandbox(ticket:string,confirmed:boolean):Promise<Result>{
 const admin=await actor();if(!admin||!uuidPattern.test(ticket))return {error:"Not authorized."};
 try{const t=(await getTickets(admin.id)).find(x=>x.id===ticket);
 if(!t||confirmed&&!t.guests.every(g=>g.table_number&&g.seat_number))return {error:"Reserve test seats first."};
 const {data:{user}}=await (await createClient()).auth.getUser();
 if(!user?.email||user.id!==admin.id||user.email.toLowerCase()!==t.email.toLowerCase())return {error:"Only your own verified email can receive sandbox passes."};
 const label="TEST-"+t.id.slice(0,8).toUpperCase();
 await sendInvitation({id:t.id,email:t.email,ticket_type:t.ticket_type,print_number:label,booking_short_id:label,guests:t.guests.map(g=>({guest_name:"Sample Guest "+g.guest_index,guest_index:g.guest_index,scan_token:g.scan_token,table_number:g.table_number,seat_number:g.seat_number})),...(!confirmed?{receipt_number:label,receipt_pdf:await sampleReceipt(label)}:{})},confirmed,true);return {ok:true};
 }catch{return {error:"Test email was not accepted. Check Resend settings."};}
}
export async function resetSandbox(confirmation:string):Promise<Result>{
 const admin=await actor();if(!admin||confirmation!=="RESET SANDBOX")return {error:"Confirm sandbox reset."};
 const {error}=await createAdminClient().rpc("dinner_sandbox_reset",{p_actor:admin.id});return error?{error:error.message}:{ok:true};
}
export async function resetLiveTestTickets(ids:string[],confirmation:string,password:string):Promise<Result&{tickets?:number;seatsReleased?:number}>{
 const admin=await actor();
 if(!admin||!Array.isArray(ids)||ids.length<1||ids.length>20||new Set(ids).size!==ids.length||ids.some(id=>!uuidPattern.test(id))||confirmation!=="RESET TEST TICKETS"||typeof password!=="string"||!password||password.length>512)return {error:"Select exact test tickets and confirm with your password."};
 const client=await createClient();const {data:{user}}=await client.auth.getUser();if(!user?.email||user.id!==admin.id)return {error:"Sign in again."};
 const auth=await client.auth.signInWithPassword({email:user.email,password});if(auth.error||auth.data.user?.id!==admin.id)return {error:"Password verification failed."};
 const {data,error}=await createAdminClient().rpc("dinner_reset_selected_tests",{p_actor:admin.id,p_ids:ids,p_confirmation:confirmation});
 if(error)return {error:error.message};revalidatePath("/dinner-tickets");revalidatePath("/receipts");revalidatePath("/");
 return {ok:true,tickets:data.tickets,seatsReleased:data.seats_released};
}
