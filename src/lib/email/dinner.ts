import { renderDinnerTicket } from "./dinner-ticket-pdf";
import { Resend } from "resend";
import { generateQrDataUri } from "@/lib/qr";
import { dinnerPrefix, dinnerTypes, type DinnerType } from "@/lib/dinner";

export type DinnerMail = { email:string; ticket_type:DinnerType; print_number:string; guest_name?:string; guest_index?:number; scan_token?:string; booking_reference?:string; booking_short_id?:string; booking_pile_id?:string; receipt_number?:string; receipt_pdf?:Buffer };
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]??c));
export async function sendDinnerMail(data:DinnerMail,idempotencyKey:string,test=false) {
  if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM) throw new Error("The email provider is not configured.");
  const resend=new Resend(process.env.RESEND_API_KEY);
  const isGuest=!!data.scan_token;
  const type=dinnerTypes[data.ticket_type].label;
  const title=test?"TEST — not valid for admission":isGuest?"Your invitation.":"Payment confirmed.";
  const detail=isGuest
    ? "Your designed virtual ticket PDF is attached. Present the individual QR and university identification at the entrance. Your seat will be assigned separately. Do not share this QR."
    : "Your official payment receipt is attached. Use the ticket ID at the top of your ticket on the dinner website when reservations open. The previous short ID and full reference remain valid. The full private booking reference still works. A verification code will be sent to this payer email. Do not share it.";
  const qr=isGuest?await generateQrDataUri(dinnerPrefix+data.scan_token):null;
  const ticketPdf=qr?await renderDinnerTicket({guestName:data.guest_name??"Guest",ticketNumber:data.print_number,ticketType:type,guestIndex:data.guest_index??1,qrDataUri:qr,test,...(data.booking_short_id?{bookingShortId:data.booking_short_id}:{}),...(data.booking_pile_id?{bookingPileId:data.booking_pile_id}:{})}):null;
  if(!isGuest&&!data.receipt_pdf)throw new Error("Official receipt attachment unavailable.");
  const reference=isGuest?"":data.booking_reference??"";
  const text=[title, data.guest_name?("Guest: "+data.guest_name):"", "MUCOSA Annual Dinner · Saturday, 10 April 2027",type,"Ticket number: "+data.print_number,data.booking_pile_id?("Ticket / pile ID: "+data.booking_pile_id):"",data.booking_short_id?("Short booking ID: "+data.booking_short_id):"",detail,data.receipt_number?("Receipt: "+data.receipt_number):"",reference?("Private booking reference: "+reference):"",test?"This demonstration QR is not registered in the event database.":""].filter(Boolean).join("\n\n");
  const html=`<div style="background:#f3f0e8;padding:20px;font-family:Arial,sans-serif"><div style="max-width:520px;margin:auto;background:#171510;color:#f8efdb;border:1px solid #b99c61;padding:28px;text-align:center;border-radius:8px">${data.booking_pile_id?`<p style="background:#d1b574;color:#171510;font-size:24px;font-weight:bold;letter-spacing:2px;padding:10px">${escape(data.booking_pile_id)}</p>`:""}<p style="font-size:12px;letter-spacing:3px;color:#d1b574">MUCOSA ANNUAL DINNER • 2027</p><h1 style="font:32px Georgia,serif;color:#f5e8cb">${escape(title)}</h1><p>Saturday, 10 April 2027 · ${escape(type)}</p>${data.guest_name?`<h2 style="font:24px Georgia,serif">${escape(data.guest_name)}</h2>`:""}<p style="color:#dac18b;word-break:break-all">Ticket number: ${escape(data.print_number)}</p>${data.booking_short_id?`<p style="background:#f5e8cb;color:#171510;padding:14px;border-radius:5px"><span style="font-size:11px;letter-spacing:1px">SHORT BOOKING ID</span><br/><strong style="font-size:25px;letter-spacing:3px">${escape(data.booking_short_id)}</strong></p>`:""}${qr?`<img src="cid:dinner-qr" width="240" height="240" alt="Individual QR admission pass" style="display:block;margin:20px auto;background:white;padding:10px"/>`:""}${reference?`<p style="background:#f5e8cb;color:#171510;padding:12px;word-break:break-all">${escape(reference)}</p>`:""}<p style="font-size:14px;line-height:1.6">${escape(detail)}</p>${test?"<p>Demonstration only. This QR cannot admit anyone.</p>":""}</div></div>`;
  const {error}=await resend.emails.send({from:process.env.EMAIL_FROM,to:data.email,subject:(test?"[TEST] ":"")+"MUCOSA Dinner 2027 — "+(isGuest?"your virtual ticket":"your receipt and booking reference"),text,html,attachments:qr&&ticketPdf?[{filename:"MUCOSA-Dinner-Ticket.pdf",content:Buffer.from(ticketPdf)},{filename:"MUCOSA-Dinner-QR.png",content:qr.split(",")[1],contentId:"dinner-qr"}]:[{filename:"MUCOSA-Receipt-"+data.receipt_number+".pdf",content:data.receipt_pdf!}]},{idempotencyKey});
  if(error) throw new Error("Email provider did not accept the message.");
}


export async function sendShortBookingId(email:string, shortId:string, reference:string, printNumber:string,idempotencyKey:string,pileId?:string){
  if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM)throw new Error("Email service unavailable.");
  const resend=new Resend(process.env.RESEND_API_KEY);
  const {error}=await resend.emails.send({from:process.env.EMAIL_FROM,to:email,subject:"MUCOSA Dinner 2027 — your short booking ID",text:(pileId?"Your ticket / pile ID is "+pileId+". ":"")+"Your short booking ID is "+shortId+". Use it on the dinner website when seat reservations open. Your original ticket number ("+printNumber+") and full booking reference ("+reference+") remain unchanged. Seat booking still requires email verification.",html:`<div style="max-width:500px;margin:auto;background:#171510;color:#f8efdb;padding:28px;font:15px Arial,sans-serif;text-align:center"><p style="color:#d5bb81;letter-spacing:2px">MUCOSA DINNER 2027</p><h1 style="font:28px Georgia,serif">Your booking IDs</h1>${pileId?`<p style="background:#d1b574;color:#171510;font-size:25px;font-weight:bold;padding:12px">${escape(pileId)}</p>`:""}<p style="background:#f5e8cb;color:#171510;font-size:28px;font-weight:bold;padding:15px;letter-spacing:3px">${escape(shortId)}</p><p>Use this ID when booking seats. Email verification is still required.</p><p>Original ticket number: ${escape(printNumber)}</p><p style="font-size:12px;word-break:break-all">Full booking reference: ${escape(reference)}</p><p>Your existing ticket and QR are unchanged.</p></div>`},{idempotencyKey});
  if(error)throw new Error("Email not accepted.");
}
