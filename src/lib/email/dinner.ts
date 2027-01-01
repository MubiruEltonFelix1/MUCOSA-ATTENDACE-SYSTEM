import { renderDinnerTicket } from "./dinner-ticket-pdf";
import { Resend } from "resend";
import { generateQrDataUri } from "@/lib/qr";
import { dinnerPrefix, dinnerTypes, type DinnerType } from "@/lib/dinner";
import { dinnerEmailLayout, emailParagraph, emailCode, emailDetails, emailQr, emailReference, emailBookingButton, emailNote } from "./dinner-layout";

export type DinnerMail = { email:string; ticket_type:DinnerType; print_number:string; guest_name?:string; guest_index?:number; scan_token?:string; booking_reference?:string; booking_short_id?:string; booking_pile_id?:string; receipt_number?:string; receipt_pdf?:Buffer };
export async function sendDinnerMail(data:DinnerMail,idempotencyKey:string,test=false) {
  if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM) throw new Error("The email provider is not configured.");
  const resend=new Resend(process.env.RESEND_API_KEY);
  const isGuest=!!data.scan_token;
  const type=dinnerTypes[data.ticket_type].label;
  const title=test?"TEST — not valid for admission":isGuest?"Your invitation.":"Payment confirmed.";
  const detail=isGuest
    ? "Your designed virtual ticket PDF is attached. Present the individual QR and university identification at the entrance. Reserve your seat on the dinner website using your booking ID and email verification. Do not share this QR."
    : "Your official payment receipt is attached. Use the ticket ID at the top of your ticket on the dinner website to reserve your seat. The previous short ID and full private booking reference remain valid. A verification code will be sent to this payer email. Do not share it.";
  const qr=isGuest?await generateQrDataUri(dinnerPrefix+data.scan_token):null;
  const ticketPdf=qr?await renderDinnerTicket({guestName:data.guest_name??"Guest",ticketNumber:data.print_number,ticketType:type,guestIndex:data.guest_index??1,qrDataUri:qr,test,...(data.booking_short_id?{bookingShortId:data.booking_short_id}:{}),...(data.booking_pile_id?{bookingPileId:data.booking_pile_id}:{})}):null;
  if(!isGuest&&!data.receipt_pdf)throw new Error("Official receipt attachment unavailable.");
  const reference=isGuest?"":data.booking_reference??"";
  const text=[title, data.guest_name?("Guest: "+data.guest_name):"", "MUCOSA Annual Dinner · Saturday, 10 April 2027",type,"Ticket number: "+data.print_number,data.booking_pile_id?("Ticket / pile ID: "+data.booking_pile_id):"",data.booking_short_id?("Short booking ID: "+data.booking_short_id):"",detail,data.receipt_number?("Receipt: "+data.receipt_number):"",reference?("Private booking reference: "+reference):"",test?"This demonstration QR is not registered in the event database.":""].filter(Boolean).join("\n\n");
  const details:[string,string][]=[["Ticket type",type],["Ticket number",data.print_number]];
  if(data.guest_name) details.unshift(["Guest",data.guest_name]);
  if(data.receipt_number) details.push(["Receipt number",data.receipt_number]);
  const primaryId=data.booking_pile_id??data.booking_short_id;
  const body=emailParagraph(isGuest?"Your personal admission ticket is ready. Your ticket PDF is attached to this email.":"Your payment has been recorded. Your official receipt is attached to this email.")+
    (primaryId?emailCode("YOUR BOOKING ID",primaryId):"")+
    (data.booking_pile_id&&data.booking_short_id?emailDetails([["Alternative short ID",data.booking_short_id]]):"")+
    emailDetails(details)+(qr?emailQr():"")+(reference?emailReference(reference):"")+
    emailParagraph(detail)+(!test?emailBookingButton():"")+emailNote(test?"Demonstration only. This QR cannot admit anyone.":"Keep your ticket and booking details private. Booking requires verification through the payer's email.");
  const html=dinnerEmailLayout({title,eyebrow:isGuest?"YOUR VIRTUAL TICKET":"OFFICIAL RECEIPT",preheader:isGuest?"Your admission ticket is ready.":"Your payment receipt and booking details are ready.",body,test});
  const {error}=await resend.emails.send({from:process.env.EMAIL_FROM,to:data.email,subject:(test?"[TEST] ":"")+"MUCOSA Dinner 2027 — "+(isGuest?"your virtual ticket":"your receipt and booking reference"),text,html,attachments:qr&&ticketPdf?[{filename:"MUCOSA-Dinner-Ticket.pdf",content:Buffer.from(ticketPdf)},{filename:"MUCOSA-Dinner-QR.png",content:qr.split(",")[1],contentId:"dinner-qr"}]:[{filename:"MUCOSA-Receipt-"+data.receipt_number+".pdf",content:data.receipt_pdf!}]},{idempotencyKey});
  if(error) throw new Error("Email provider did not accept the message.");
}


export async function sendShortBookingId(email:string, shortId:string, reference:string, printNumber:string,idempotencyKey:string,pileId?:string){
  if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM)throw new Error("Email service unavailable.");
  const resend=new Resend(process.env.RESEND_API_KEY);
  const text=(pileId?"Your ticket / pile ID is "+pileId+". ":"")+"Your short booking ID is "+shortId+". Use it on the dinner website to reserve your seats. Your original ticket number ("+printNumber+") and full booking reference ("+reference+") remain unchanged. Seat booking still requires email verification.";
  const html=dinnerEmailLayout({title:"Your booking ID.",eyebrow:"YOUR TICKET DETAILS",preheader:"Your booking ID is ready to use.",body:emailParagraph("Use your booking ID on the dinner website to verify your ticket and select your seats.")+emailCode("YOUR BOOKING ID",pileId??shortId)+emailDetails([...(pileId?[["Alternative short ID",shortId] as [string,string]]:[]),["Original ticket number",printNumber]])+emailReference(reference)+emailBookingButton()+emailNote("Your existing ticket and QR are unchanged. Only the payer’s email can verify the ticket.")});
  const {error}=await resend.emails.send({from:process.env.EMAIL_FROM,to:email,subject:"MUCOSA Dinner 2027 — your short booking ID",text,html},{idempotencyKey});
  if(error)throw new Error("Email not accepted.");
}
