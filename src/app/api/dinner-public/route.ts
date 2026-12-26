import { createHash, createHmac, randomBytes, randomInt, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { createAdminClient } from "@/lib/supabase/admin";
import { uuidPattern } from "@/lib/dinner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const tokenPattern = /^[a-f0-9]{64}$/;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
function config() {
  const origin = process.env.DINNER_PUBLIC_ORIGIN;
  const secret = process.env.DINNER_OTP_SECRET;
  if (!origin || !secret || secret.length < 32 || !process.env.RESEND_API_KEY || !process.env.EMAIL_FROM || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return { origin, secret };
}
function reply(request: NextRequest, body: unknown, status = 200) {
  const origin = config()?.origin;
  const headers: Record<string,string> = { "Cache-Control": "no-store", "Vary": "Origin", "X-Content-Type-Options": "nosniff" };
  if (origin && request.headers.get("origin") === origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
  }
  return NextResponse.json(body,{status,headers});
}
function allowed(request: NextRequest) {
  const cfg = config();
  return cfg && request.headers.get("origin") === cfg.origin ? cfg : null;
}
export function OPTIONS(request: NextRequest) {
  return reply(request,{},allowed(request)?200:403);
}
export async function GET(request: NextRequest) {
  if (!allowed(request)) return reply(request,{error:"Live booking is not enabled."},503);
  const {data,error}=await createAdminClient().rpc("dinner_availability");
  return error ? reply(request,{error:"Availability is temporarily unavailable."},503) : reply(request,{seats:data});
}
export async function POST(request: NextRequest) {
  const cfg=allowed(request);
  if(!cfg) return reply(request,{error:"Live booking is not enabled."},503);
  if(!request.headers.get("content-type")?.startsWith("application/json")) return reply(request,{error:"Invalid request."},415);
  let input: Record<string,unknown>;
  try { const raw=await request.text(); if(raw.length>4096) return reply(request,{error:"Request too large."},413); const parsed=JSON.parse(raw); if(!parsed || typeof parsed!=="object" || Array.isArray(parsed)) throw new Error(); input=parsed; } catch { return reply(request,{error:"Invalid request."},400); }
  const db=createAdminClient();
  const hashCode=(challenge:string,code:string)=>createHmac("sha256",cfg.secret).update(challenge+":"+code).digest("hex");
  try {
    if(input.action==="request") {
      if(typeof input.reference!=="string" || input.reference.length>48) return reply(request,{error:"Enter your short booking ID or full reference."},400);
      const reference=input.reference.trim(), isLong=uuidPattern.test(reference);
      const short=reference.toUpperCase().replace(/[\s-]+/g,"");
      const isPile=/^[2-9A-HJ-NP-Z]{6}[SCTV][1-9][0-9]{0,8}$/.test(short);
      if(!isLong&&!isPile&&!/^[2-9A-HJ-NP-Z]{8}$/.test(short))return reply(request,{error:"Enter the booking ID on your ticket or full reference."},400);
      const challenge=randomUUID(), code=randomInt(0,100000000).toString().padStart(8,"0");
      const {data:email,error}=isLong?await db.rpc("dinner_otp_request",{p_reference:reference,p_challenge:challenge,p_hash:hashCode(challenge,code)}):isPile?await db.rpc("dinner_otp_request_pile",{p_pile:short,p_challenge:challenge,p_hash:hashCode(challenge,code)}):await db.rpc("dinner_otp_request_short",{p_short:short,p_challenge:challenge,p_hash:hashCode(challenge,code)});
      if(error) return reply(request,{error:"Verification is temporarily unavailable."},503);
      if(email) {
        const resend=new Resend(process.env.RESEND_API_KEY);
        const {error:sendError}=await resend.emails.send({from:process.env.EMAIL_FROM!,to:email,subject:"MUCOSA Dinner 2027 — booking verification",text:"Your seat booking verification code is "+code+". It expires in 10 minutes. Do not share this code. If you did not request it, ignore this message."});
        if(sendError) console.error("Dinner OTP email delivery failed");
      }
      return reply(request,{challenge,message:"If your booking reference is eligible, a code will be sent to the payer email. Check your inbox."});
    }
    if(input.action==="verify") {
      if(typeof input.challenge!=="string" || !uuidPattern.test(input.challenge) || typeof input.code!=="string" || !/^\d{8}$/.test(input.code)) return reply(request,{error:"Enter the eight-digit verification code."},400);
      const session=randomBytes(32).toString("hex");
      const {data,error}=await db.rpc("dinner_otp_verify",{p_challenge:input.challenge,p_hash:hashCode(input.challenge,input.code),p_session:digest(session)});
      if(error) return reply(request,{error:"Verification is temporarily unavailable."},503);
      if(!data) return reply(request,{error:"Code incorrect, expired or already used."},401);
      return reply(request,{session,ticket:data});
    }
    const bearer=request.headers.get("authorization")?.replace(/^Bearer /,"")??"";
    if(!tokenPattern.test(bearer)) return reply(request,{error:"Verify your booking first."},401);
    const session=digest(bearer);
    if(input.action==="hold") {
      if(!Array.isArray(input.seats) || input.seats.length<1 || input.seats.length>8 || input.seats.some(s=>!s || typeof s!=="object" || !Number.isInteger(s.table) || !Number.isInteger(s.seat))) return reply(request,{error:"Invalid seats."},400);
      const {data,error}=await db.rpc("dinner_hold",{p_session:session,p_seats:input.seats});
      if(error) return reply(request,{error:"Could not hold these seats. Refresh availability and verify your ticket again if needed."},409);
      return reply(request,{expiresAt:data});
    }
    if(input.action==="confirm"){
      const {data,error}=await db.rpc("dinner_confirm",{p_session:session});
      if(error) return reply(request,{error:"Could not confirm your seats. Your hold may have expired."},409);
      return reply(request,{assignments:data});
    }
    return reply(request,{error:"Unknown action."},400);
  } catch { return reply(request,{error:"Booking is temporarily unavailable."},503); }
}
