import { Resend } from "resend";
import { generateQrDataUri } from "@/lib/qr";
import { dinnerPrefix, dinnerTypes, type DinnerType } from "@/lib/dinner";

export type DinnerMail = { email:string; ticket_type:DinnerType; print_number:string; guest_name?:string; guest_index?:number; scan_token?:string; booking_reference?:string };
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]??c));
export async function sendDinnerMail(data:DinnerMail,idempotencyKey:string,test=false) {
  if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM) throw new Error("The email provider is not configured.");
  const resend=new Resend(process.env.RESEND_API_KEY);
  const isGuest=!!data.scan_token;
  const type=dinnerTypes[data.ticket_type].label;
  const title=test?"TEST — not valid for admission":isGuest?"Your invitation.":"Reserve your seats.";
  const detail=isGuest
    ? "Present your attached individual QR pass and university identification at the entrance. Your seat will be assigned separately. Do not share this QR."
    : "Keep the private booking reference below. When online reservations open, use it on the dinner website. A verification code will be sent to this payer email. Do not share it.";
  const qr=isGuest?await generateQrDataUri(dinnerPrefix+data.scan_token):null;
  const reference=isGuest?"":data.booking_reference??"";
  const text=[title, data.guest_name?("Guest: "+data.guest_name):"", "MUCOSA Annual Dinner · Saturday, 10 April 2027",type,"Ticket number: "+data.print_number,detail,reference?("Private booking reference: "+reference):"",test?"This demonstration QR is not registered in the event database.":""].filter(Boolean).join("\n\n");
  const html=`<div style="background:#f3f0e8;padding:20px;font-family:Arial,sans-serif"><div style="max-width:520px;margin:auto;background:#171510;color:#f8efdb;border:2px solid #b99c61;padding:28px;text-align:center"><p style="font-size:12px;letter-spacing:3px;color:#d1b574">MUCOSA ANNUAL DINNER • 2027</p><h1 style="font:32px Georgia,serif;color:#f5e8cb">${escape(title)}</h1><p>Saturday, 10 April 2027 · ${escape(type)}</p>${data.guest_name?`<h2 style="font:24px Georgia,serif">${escape(data.guest_name)}</h2>`:""}<p style="color:#dac18b;word-break:break-all">Ticket number: ${escape(data.print_number)}</p>${qr?`<img src="cid:dinner-qr" width="240" height="240" alt="Individual QR admission pass" style="display:block;margin:20px auto;background:white;padding:10px"/>`:""}${reference?`<p style="background:#f5e8cb;color:#171510;padding:12px;word-break:break-all">${escape(reference)}</p>`:""}<p style="font-size:14px;line-height:1.6">${escape(detail)}</p>${test?"<p>Demonstration only. This QR cannot admit anyone.</p>":""}</div></div>`;
  const {error}=await resend.emails.send({from:process.env.EMAIL_FROM,to:data.email,subject:(test?"[TEST] ":"")+"MUCOSA Dinner 2027 — "+(isGuest?"your virtual ticket":"your private booking reference"),text,html,...(qr?{attachments:[{filename:"MUCOSA-Dinner-QR.png",content:qr.split(",")[1],contentId:"dinner-qr"}]}:{})},{idempotencyKey});
  if(error) throw new Error("Email provider did not accept the message.");
}
