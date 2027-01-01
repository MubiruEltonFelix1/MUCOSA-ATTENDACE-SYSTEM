/** Shared transactional dinner email themes. Inline styles and table layout work without images or JavaScript. */
export const escapeEmail = (value: string) => value.replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c] ?? c));
const e = escapeEmail;
const gold = "#C9AD72", emerald = "#063B2B", ink = "#17352A", ivory = "#F7F2E7";
const bookingUrl = "https://mucosa-dinner-2027.vercel.app/?returning=true#booking";

export function emailParagraph(text: string) {
  return `<p style="margin:0 0 18px;font:16px/1.65 Arial,Helvetica,sans-serif;color:#35483D;">${e(text)}</p>`;
}
export function emailCode(label: string, code: string, otp = false) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;border-collapse:separate;background:#E9F0E9;border:1px solid #C9DACD;border-radius:12px;"><tr><td align="center" style="padding:22px 10px 24px;"><p style="margin:0 0 11px;font:bold 11px/1.4 Arial,Helvetica,sans-serif;letter-spacing:2px;color:#335C48;">${e(label)}</p><p style="margin:0;font:${otp?"bold 32px/1.3 'Courier New',monospace":"bold 24px/1.4 Arial,Helvetica,sans-serif"};letter-spacing:${otp?"3px":"1px"};color:${emerald};overflow-wrap:anywhere;word-wrap:break-word;">${e(code)}</p>${otp?'<p style="margin:10px 0 0;font:13px/1.4 Arial,Helvetica,sans-serif;color:#4B6455;">Valid for 10 minutes · One-time use</p>':""}</td></tr></table>`;
}
export function emailLabel(label: string, value: string) {
  return `<tr><td style="padding:11px 0;border-bottom:1px solid #DED9CD;font:13px/1.45 Arial,Helvetica,sans-serif;color:#526255;vertical-align:top;width:39%;">${e(label)}</td><td align="right" style="padding:11px 0 11px 10px;border-bottom:1px solid #DED9CD;font:bold 14px/1.45 Arial,Helvetica,sans-serif;color:${ink};overflow-wrap:anywhere;word-break:break-word;">${e(value)}</td></tr>`;
}
export function emailDetails(rows: [string,string][]) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 23px;border-collapse:collapse;table-layout:fixed;">${rows.map(([label,value])=>emailLabel(label,value)).join("")}</table>`;
}
export function emailNote(text: string) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:10px 0 0;background:#F1E9D7;border-left:3px solid ${gold};"><tr><td style="padding:13px 15px;font:13px/1.6 Arial,Helvetica,sans-serif;color:#544C39;">${e(text)}</td></tr></table>`;
}
export function emailBookingButton(label = "Book your seat", url = bookingUrl) {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin:8px 0 20px;"><tr><td align="center" bgcolor="${emerald}" style="border-radius:7px;"><a href="${e(url)}" style="display:block;padding:16px 18px;color:#FFFFFF;text-decoration:none;font:bold 15px/1.4 Arial,Helvetica,sans-serif;">${e(label)} &rarr;</a></td></tr></table>`;
}
export function emailQr() {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;background:#FFFFFF;border:1px solid #E3DDCF;border-radius:10px;"><tr><td align="center" style="padding:20px 12px;"><img src="cid:dinner-qr" alt="Individual admission QR code — also inside your attached ticket PDF" width="208" height="208" style="display:block;border:0;width:100%;max-width:208px;height:auto;margin:0 auto 12px;"/><p style="margin:0;font:bold 13px/1.5 Arial,Helvetica,sans-serif;color:${ink};">Your admission QR</p><p style="margin:5px 0 0;font:12px/1.5 Arial,Helvetica,sans-serif;color:#526255;">Keep it private. Present it at the entrance.</p></td></tr></table>`;
}
export function emailReference(reference: string) {
  return `<p style="margin:16px 0 4px;font:bold 12px/1.5 Arial,Helvetica,sans-serif;color:#526255;">FULL PRIVATE BOOKING REFERENCE</p><p style="margin:0 0 20px;font:13px/1.6 'Courier New',monospace;color:${ink};word-break:break-all;">${e(reference)}</p>`;
}

export function dinnerEmailLayout({title,preheader,body,eyebrow,test=false}:{title:string;preheader:string;body:string;eyebrow:string;test?:boolean}) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${e(title)} | MUCOSA Dinner 2027</title><style>@media only screen and (max-width:480px){.outer{padding:12px 8px!important}.body-pad{padding:28px 20px!important}.head-pad{padding:30px 18px!important}.headline{font-size:30px!important}}</style></head>
<body style="margin:0;padding:0;background:#EDECE5;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
<div style="display:none;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;">${e(preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#EDECE5"><tr><td class="outer" align="center" style="padding:30px 12px;">
<!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:560px;border-collapse:separate;border-spacing:0;background:${ivory};border:1px solid #D5D0C2;border-radius:14px;overflow:hidden;">
<tr><td bgcolor="${emerald}" class="head-pad" align="center" style="background:${emerald};border-top:4px solid ${gold};padding:36px 24px 31px;border-radius:13px 13px 0 0;">
<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" valign="middle" style="width:45px;height:45px;border:1px solid ${gold};font:28px/1 Georgia,'Times New Roman',serif;color:#F3DFB4;">M</td></tr></table>
<p style="margin:14px 0 5px;font:bold 11px/1.5 Arial,Helvetica,sans-serif;letter-spacing:2.6px;color:#E5CC94;">MUCOSA ANNUAL DINNER 2027</p>
<p style="margin:0;font:italic 23px/1.35 Georgia,'Times New Roman',serif;color:#FFF7E8;">An Emerald Reverie</p>
<p style="margin:9px 0 0;font:12px/1.5 Arial,Helvetica,sans-serif;color:#E5CC94;">Saturday, 10 April 2027</p>
</td></tr>
<tr><td class="body-pad" style="padding:34px 36px 36px;background:${ivory};">
${test?'<p style="margin:0 0 18px;background:#F1E3CB;border:1px solid #AC7B36;padding:10px;color:#5D4222;font:bold 12px/1.5 Arial,Helvetica,sans-serif;text-align:center;">TEST EMAIL · NOT VALID FOR ADMISSION</p>':""}
<p style="margin:0 0 8px;font:bold 11px/1.5 Arial,Helvetica,sans-serif;letter-spacing:2px;color:#52745E;">${e(eyebrow)}</p>
<h1 class="headline" style="margin:0 0 16px;font:normal 35px/1.12 Georgia,'Times New Roman',serif;color:${ink};">${e(title)}</h1>
${body}
</td></tr>
<tr><td align="center" bgcolor="#E8E8DB" style="padding:22px 20px;border-top:1px solid #D7DCCC;border-radius:0 0 13px 13px;">
<p style="margin:0 0 6px;font:italic 17px/1.4 Georgia,'Times New Roman',serif;color:${ink};">Where elegance meets enchantment.</p>
<p style="margin:0;font:12px/1.55 Arial,Helvetica,sans-serif;color:#526255;">Mbarara University Computing Students' Association<br>Official MUCOSA Dinner correspondence</p>
</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}

export function dinnerVerificationEmail(code: string) {
  if (!/^\d{8}$/.test(code)) throw new Error("Invalid dinner verification code.");
  return {
    text: "Your MUCOSA Dinner 2027 seat booking verification code is " + code + ". It expires in 10 minutes and can only be used once. Return to the booking screen to enter it. Do not share this code. If you did not request it, ignore this email.",
    html: dinnerEmailLayout({
      eyebrow:"SECURE SEAT RESERVATION",
      title:"Your seat awaits.",
      preheader:"Confirm your email to continue your MUCOSA Dinner seat reservation.",
      body: emailParagraph("Enter the eight-digit code below on the booking screen to verify your ticket and choose your seat.") + emailCode("YOUR VERIFICATION CODE",code,true) + emailNote("Never share this code. If you did not request it, you can safely ignore this email. No seat has been reserved yet.")
    })
  };
}
