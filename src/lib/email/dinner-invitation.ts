import { createHmac, createHash } from "node:crypto";
import { Resend } from "resend";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateQrDataUri } from "@/lib/qr";
import { dinnerPrefix, dinnerTypes, type DinnerType } from "@/lib/dinner";
import { renderDinnerTicket } from "./dinner-ticket-pdf";
import { dinnerEmailLayout, emailParagraph, emailCode, emailDetails, emailQr, emailBookingButton, emailNote } from "./dinner-layout";

type Guest={guest_name:string;guest_index:number;scan_token:string;table_number?:number|null;seat_number?:number|null};
export type Invitation={id:string;email:string;ticket_type:DinnerType;print_number:string;booking_pile_id?:string|null;booking_short_id?:string;guests:Guest[];receipt_number?:string;receipt_pdf?:Buffer};
export async function privateBookingLink(id:string,purpose:"invitation"|"confirmation"){
  const secret=process.env.DINNER_OTP_SECRET, origin=process.env.DINNER_PUBLIC_ORIGIN;
  if(!secret||secret.length<32||!origin)throw new Error("Booking link configuration unavailable.");
  const url=new URL(origin==="https://mucosa-dinner-2027.vercel.app"?"https://mucosadinner.online":origin);
  if(url.protocol!=="https:")throw new Error("Invalid booking origin.");
  const token=createHmac("sha256",secret).update("mucosa-dinner-magic-v1:"+purpose+":"+id).digest("hex");
  const {data,error}=await createAdminClient().rpc("dinner_magic_issue",{p_ticket:id,p_hash:createHash("sha256").update(token).digest("hex"),p_purpose:purpose});
  if(error||!data)throw new Error("Booking link unavailable.");
  // Fragment never goes into HTTP requests or referrer headers. No third-party tracking link.
  url.searchParams.set("returning","true");url.hash="magic="+token;
  return url.toString();
}
export async function sendInvitation(data:Invitation,confirmed=false,test=false){
  if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM)throw new Error("Email configuration unavailable.");
  if(!data.guests.length||(!confirmed&&!test&&!data.receipt_pdf))throw new Error("Missing admission or receipt.");
  const link=test?"https://mucosadinner.online/?returning=true#booking":await privateBookingLink(data.id,confirmed?"confirmation":"invitation");
  const type=dinnerTypes[data.ticket_type].label;
  const bookingId=data.booking_pile_id??data.booking_short_id??data.print_number;
  const passes=await Promise.all(data.guests.map(async g=>{
    const qr=await generateQrDataUri((test?"MUCOSA-DINNER-TEST-2027:":dinnerPrefix)+g.scan_token);
    const pdf=await renderDinnerTicket({guestName:g.guest_name,ticketNumber:data.print_number,ticketType:type,guestIndex:g.guest_index,qrDataUri:qr,test,...(data.booking_short_id?{bookingShortId:data.booking_short_id}:{}),...(data.booking_pile_id?{bookingPileId:data.booking_pile_id}:{}),...(confirmed&&g.table_number&&g.seat_number?{table:g.table_number,seat:g.seat_number}:{})});
    return {filename:"MUCOSA-Ticket-"+g.guest_index+".pdf",content:Buffer.from(pdf)};
  }));
  const qr= data.guests.length===1?await generateQrDataUri((test?"MUCOSA-DINNER-TEST-2027:":dinnerPrefix)+data.guests[0].scan_token):null;
  const attachments=[...passes,...(data.receipt_pdf?[{filename:"MUCOSA-Receipt-"+data.receipt_number+".pdf",content:data.receipt_pdf}]:[]),...(qr?[{filename:"MUCOSA-Admission-QR.png",content:qr.split(",")[1],contentId:"dinner-qr"}]:[])];
  const rows:[string,string][]=[["Ticket type",type],["Seats",String(data.guests.length)],...(data.receipt_number?[["Receipt",data.receipt_number] as [string,string]]:[])];
  if(confirmed)for(const g of data.guests)rows.push([g.guest_name,"Table "+g.table_number+" · Seat "+g.seat_number]);
  const body=(test?emailNote("TEST MODE ONLY. No real payment, receipt, seat or admission is issued. This QR works only in the administrator sandbox."):"")+emailParagraph(test?(confirmed?"Your sandbox seat assignment is confirmed. Your updated test passes are attached.":"Your sample invitation and test passes are attached. No real payment has been recorded."):confirmed?"Your place at the table is reserved. Your updated admission tickets, including your table and seat assignments, are attached.":"Your invitation is secured. Your admission ticket"+(data.guests.length>1?"s are":" is")+" attached, together with your official payment receipt.")+
    (test?"":emailBookingButton(confirmed?"View your reservation":"Reserve your "+(data.ticket_type==="table"?"table":data.guests.length===1?"seat":"seats"),link))+
    emailDetails(rows)+emailCode("YOUR BOOKING ID",bookingId)+(qr?emailQr():"")+
    emailNote(test?"Open Dinner Tickets → Test mode in the attendance system. Test passes cannot authorize live admission.":"This private link works once and expires in 30 days or at the end of the event, whichever comes first. If it has expired or already been used, enter your booking ID on the dinner website to verify by email. Do not share the link or your QR. Bring your admission pass and university ID.");
  const title=test?(confirmed?"Test reservation confirmed.":"Test invitation."):confirmed?"See you at the table.":"You're invited.";
  const text=[...(test?["TEST MODE ONLY — no real receipt, seat or admission. Use the administrator sandbox."]:[]),title,"MUCOSA Annual Dinner · 10 April 2027",type,"Booking ID: "+bookingId,confirmed?data.guests.map(g=>g.guest_name+": Table "+g.table_number+", Seat "+g.seat_number).join("\n"):test?"Your test pass is attached.":"Your tickets and receipt are attached.",...(test?[]:[link,"Private, single-use link. Do not share. Use your booking ID and email verification if the link is unavailable."])].join("\n\n");
  const html=dinnerEmailLayout({title,eyebrow:confirmed?"RESERVATION CONFIRMED":"YOUR OFFICIAL INVITATION",preheader:confirmed?"Your updated admission passes are ready.":"Your invitation and payment receipt are ready.",body,test});
  const {error}=await new Resend(process.env.RESEND_API_KEY).emails.send({from:process.env.EMAIL_FROM,to:data.email,subject:(test?"[TEST] ":"")+"MUCOSA Dinner 2027 — "+(confirmed?"your confirmed seats":"your invitation and receipt"),text,html,attachments},{idempotencyKey:"dinner2027/"+data.id+(confirmed?"/confirmation-v1":"/invitation-v1")});
  if(error)throw new Error("Provider did not accept email.");
}
