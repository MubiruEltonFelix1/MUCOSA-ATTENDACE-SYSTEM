import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

export type TicketArt = { guestName:string; ticketNumber:string; ticketType:string; guestIndex:number; bookingShortId?:string; bookingPileId?:string; qrDataUri:string; test?:boolean; table?:number; seat?:number };
const dark=rgb(.055,.059,.052), gold=rgb(.79,.66,.40), muted=rgb(.65,.62,.54), cream=rgb(.97,.94,.87), panel=rgb(.10,.10,.085);
function printable(text:string,font:PDFFont){
  // Standard PDF fonts cover Latin names. Preserve full name in the email if a glyph is unsupported.
  return Array.from(text).map(ch=>{try{font.encodeText(ch);return ch;}catch{return "?";}}).join("");
}
export async function renderDinnerTicket(data:TicketArt){
  const pdf=await PDFDocument.create();
  pdf.setTitle("MUCOSA Annual Dinner 2027 - Admission ticket");
  pdf.setAuthor("MUCOSA");
  pdf.setCreationDate(new Date("2027-01-01T00:00:00Z"));
  pdf.setModificationDate(new Date("2027-01-01T00:00:00Z"));
  const page=pdf.addPage([420,690]);
  const serif=await pdf.embedFont(StandardFonts.TimesRoman), sans=await pdf.embedFont(StandardFonts.Helvetica), bold=await pdf.embedFont(StandardFonts.HelveticaBold), mono=await pdf.embedFont(StandardFonts.Courier);
  const center=(value:string,y:number,size:number,font:PDFFont,color=cream,maxWidth=350)=>{
    const text=printable(value,font);let fs=size;
    while(fs>8&&font.widthOfTextAtSize(text,fs)>maxWidth)fs-=.5;
    page.drawText(text,{x:(420-font.widthOfTextAtSize(text,fs))/2,y,size:fs,font,color});
  };
  const line=(x1:number,y1:number,x2:number,y2:number,color=gold,width=.6)=>page.drawLine({start:{x:x1,y:y1},end:{x:x2,y:y2},thickness:width,color});
  page.drawRectangle({x:0,y:0,width:420,height:690,color:dark});
  page.drawRectangle({x:15,y:15,width:390,height:660,borderColor:gold,borderWidth:.9});
  page.drawRectangle({x:22,y:22,width:376,height:646,borderColor:rgb(.31,.27,.17),borderWidth:.4});
  // Quiet geometric corner flourishes, no stock imagery or generic decorations.
  for(const [x,y,sx,sy] of [[29,661,1,-1],[391,661,-1,-1],[29,29,1,1],[391,29,-1,1]]){
    line(x,y,x+sx*27,y,gold,1.3);line(x,y,x,y+sy*27,gold,1.3);
  }
  if(data.bookingPileId){
    page.drawRectangle({x:100,y:642,width:220,height:23,color:gold});
    center(data.bookingPileId,650,14,bold,dark,208);
  }
  page.drawCircle({x:210,y:data.bookingPileId?615:630,size:19,borderColor:gold,borderWidth:.8});
  center("M",data.bookingPileId?604:619,28,serif,gold);
  center("M U C O S A",data.bookingPileId?579:595,10,bold,gold);
  center("ANNUAL DINNER",data.bookingPileId?562:577,10,sans,muted);
  center("An evening to",537,32,serif);
  center("remember.",503,35,serif,gold);
  center("SATURDAY, 10 APRIL 2027",475,10,bold,cream);
  center("VENUE TO BE CONFIRMED",456,8.5,sans,muted);
  line(65,439,355,439,rgb(.41,.34,.21));
  center("ADMIT ONE  /  "+data.ticketType.toUpperCase(),417,9,bold,gold);
  center(data.guestName,395,24,serif,cream,340);
  center("GUEST "+data.guestIndex+"  |  TICKET NUMBER",375,8.5,sans,muted);
  center(data.ticketNumber,358,11,mono,cream,350);
  if(data.bookingShortId)center((data.bookingPileId?"ALTERNATE ID: ":"BOOK SEATS: ")+data.bookingShortId,339,11,bold,gold);
  // Clean perforation and white QR area for reliable phone and door scans.
  page.drawRectangle({x:30,y:46,width:360,height:282,color:panel});
  for(let x=32;x<390;x+=8)line(x,328,Math.min(x+4,390),328,gold,.6);
  page.drawCircle({x:22,y:328,size:8,color:dark,borderColor:gold,borderWidth:.45});
  page.drawCircle({x:398,y:328,size:8,color:dark,borderColor:gold,borderWidth:.45});
  center(data.test?"SAMPLE - NOT VALID FOR ENTRY":"YOUR PERSONAL ADMISSION PASS",305,9,bold,gold);
  const qr=await pdf.embedPng(data.qrDataUri);
  page.drawRectangle({x:127,y:125,width:166,height:166,color:rgb(1,1,1)});
  page.drawImage(qr,{x:135,y:133,width:150,height:150});
  center("Present this QR and your university ID.",105,10,sans,cream);
  center(data.table&&data.seat?`TABLE ${String(data.table).padStart(2,"0")}  /  SEAT ${String(data.seat).padStart(2,"0")}`:"Seat reservation is confirmed separately.",89,10,bold,data.table?gold:muted);
  center("Do not share your individual QR.",74,9,sans,muted);
  center("MUCOSA 2027  /  ONE ADMISSION PER GUEST",38,8,sans,gold);
  return pdf.save();
}
