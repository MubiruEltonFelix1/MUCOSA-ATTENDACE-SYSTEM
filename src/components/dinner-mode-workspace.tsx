"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Scanner } from "@yudiel/react-qr-scanner";
import { dinnerTypes, type DinnerType, type DinnerTicket } from "@/lib/dinner";
import { DinnerTicketWorkspace } from "@/components/dinner-ticket-workspace";
import { listSandbox, issueSandbox, reserveSandbox, scanSandbox, sandboxQr, emailSandbox, resetSandbox, resetLiveTestTickets, type SandboxTicket } from "@/app/(dashboard)/dinner-tickets/test-actions";
import { listDinnerTickets } from "@/app/(dashboard)/dinner-tickets/actions";

export function DinnerModeWorkspace({canIssue,initialTickets,initialError}:{canIssue:boolean;initialTickets:DinnerTicket[];initialError?:string}){
 const [mode,setMode]=useState<"live"|"test"|"reset">("live");
 const [tickets,setTickets]=useState(initialTickets);
 const [version,setVersion]=useState(0);
 async function refreshLive(){const r=await listDinnerTickets();if(!r.error){setTickets(r.tickets);setVersion(v=>v+1);}}
 if(!canIssue)return <DinnerTicketWorkspace canIssue={false} initialTickets={initialTickets} initialError={initialError}/>;
 return <div className="space-y-5">
  <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3">
    <Button variant={mode==="live"?"default":"outline"} onClick={()=>setMode("live")}>Live tickets</Button>
    <Button variant={mode==="test"?"default":"outline"} onClick={()=>setMode("test")}>Test mode</Button>
    <Button variant={mode==="reset"?"destructive":"outline"} onClick={()=>{void refreshLive();setMode("reset");}}>Controlled reset</Button>
    <span className="ml-auto text-xs font-medium text-muted-foreground">{mode==="live"?"PRODUCTION · real payments and tickets":mode==="test"?"SANDBOX · no live inventory":"RESET · selected test sales only"}</span>
  </div>
  {mode==="live"?<DinnerTicketWorkspace key={version} canIssue={canIssue} initialTickets={tickets} initialError={initialError}/>:mode==="test"?<Sandbox/>:<ResetPanel tickets={tickets} refresh={refreshLive}/>}
 </div>;
}

function ResetPanel({tickets,refresh}:{tickets:DinnerTicket[];refresh:()=>Promise<void>}){
 const [selected,setSelected]=useState<string[]>([]);const [confirmation,setConfirmation]=useState("");const [password,setPassword]=useState("");const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");const [error,setError]=useState("");
 const candidates=tickets.filter(t=>!t.revoked_at&&!t.guests.some(g=>g.checked_in_at));
 const chosen=candidates.filter(t=>selected.includes(t.id));
 async function reset(){setBusy(true);setError("");setMessage("");try{const r=await resetLiveTestTickets(chosen.map(t=>t.id),confirmation,password);if(r.error)setError(r.error);else{setMessage("Archived "+r.tickets+" test tickets; released "+r.seatsReleased+" reserved seats.");setSelected([]);setConfirmation("");await refresh();}}catch{setError("Reset could not be confirmed. Refresh before trying again.");}finally{setPassword("");setBusy(false);}}
 return <section className="space-y-4 rounded-xl border border-amber-500/50 bg-card p-5">
 <h2 className="text-xl font-semibold">Controlled reset</h2><p className="text-sm text-muted-foreground">Select only sales you know were tests. This permanently revokes their passes, archives the receipts and releases their seating. No other event, ticket or unused printed number is reset. Admitted tickets cannot be reset.</p>
 {candidates.length===0?<p className="rounded-lg bg-muted p-4 text-sm">No active unadmitted tickets available to reset.</p>:<div className="space-y-2">{candidates.map(t=><label key={t.id} className="flex items-start gap-3 rounded-lg border p-3"><input type="checkbox" className="mt-1" checked={selected.includes(t.id)} onChange={e=>setSelected(s=>e.target.checked?[...s,t.id]:s.filter(id=>id!==t.id))}/><span><b>{t.booking_pile_id??t.print_number??t.receipt_number}</b> · {dinnerTypes[t.ticket_type].label}<span className="block text-xs text-muted-foreground">{t.receipt_number} · {t.guests.map(g=>g.guest_name).join(", ")} · {t.guests.filter(g=>g.table_number!==null).length} reserved seats</span></span></label>)}</div>}
 {chosen.length>0&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();void reset();}}><p className="font-medium text-sm">{chosen.length} selected · {chosen.reduce((n,t)=>n+t.guests.filter(g=>g.table_number!==null).length,0)} seats to release.</p><label className="block text-sm">Type RESET TEST TICKETS<Input value={confirmation} onChange={e=>setConfirmation(e.target.value)} autoComplete="off" required/></label><label className="block text-sm">Re-enter your administrator password<Input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/></label><Button variant="destructive" disabled={busy||confirmation!=="RESET TEST TICKETS"||!password} type="submit">{busy?"Archiving…":"Archive selected test sales"}</Button></form>}
 {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}{message&&<p role="status" className="text-sm text-emerald-600">{message}</p>}
 </section>;
}
function Sandbox(){
 const [tickets,setTickets]=useState<SandboxTicket[]>([]);const [type,setType]=useState<DinnerType>("single");const [selected,setSelected]=useState("");const [table,setTable]=useState(3);const [seats,setSeats]=useState<number[]>([]);const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [message,setMessage]=useState("");const [raw,setRaw]=useState("");const [camera,setCamera]=useState(false);const [qr,setQr]=useState("");const [scanStatus,setScanStatus]=useState("");const [confirmReset,setConfirmReset]=useState("");
 const current=tickets.find(t=>t.id===selected);const booked=new Set(tickets.flatMap(t=>t.guests.filter(g=>g.table_number===table&&g.seat_number!==null).map(g=>g.seat_number)));
 async function reload(){const r=await listSandbox();if(r.error)setError(r.error);else setTickets(r.tickets);}
 useEffect(()=>{void reload();},[]);
 useEffect(()=>{setSeats([]);setTable(current?.ticket_type==="lecturer"?1:3);setQr("");},[selected,current?.ticket_type]);
 async function run(fn:()=>Promise<{ok?:boolean;error?:string}>,success:string){if(busy)return;setBusy(true);setError("");setMessage("");try{const r=await fn();if(r.error)setError(r.error);else{setMessage(success);await reload();}}catch{setError("Test operation could not be confirmed.");}finally{setBusy(false);}}
 async function scan(payload:string,admit=false){setRaw(payload);setCamera(false);setBusy(true);setError("");setScanStatus("");try{const r=await scanSandbox(payload,admit);if(r.error)setError(r.error);else{setScanStatus(r.status??"");await reload();}}catch{setError("Test scanner unavailable.");}finally{setBusy(false);}}
 return <section className="space-y-5 rounded-xl border-2 border-amber-500 bg-card p-4 md:p-6">
 <div className="rounded-lg bg-amber-100 p-4 text-amber-950"><h2 className="text-xl font-semibold">Test mode · isolated sandbox</h2><p className="text-sm">Practice ticket issuance, seating, QR admission, and invitation/confirmation emails. Nothing here issues a live receipt, consumes printed stock, or reserves a real seat. Emails go only to your own account.</p></div>
 <div className="flex flex-wrap gap-2 items-end"><label className="text-sm">Sample ticket type<select className="block rounded-md border bg-background p-2" value={type} onChange={e=>setType(e.target.value as DinnerType)}>{Object.entries(dinnerTypes).map(([k,v])=><option value={k} key={k}>{v.label} · {v.seats} seats</option>)}</select></label><Button disabled={busy} onClick={()=>void run(()=>issueSandbox(type),"Sample ticket created.")}>Issue test ticket</Button></div>
 <div className="grid gap-2 md:grid-cols-2">{tickets.map(t=><button key={t.id} type="button" onClick={()=>setSelected(t.id)} className={"rounded-lg border p-3 text-left "+(selected===t.id?"border-emerald-600 bg-emerald-500/10":"")}><b>TEST-{t.id.slice(0,8).toUpperCase()}</b><p className="text-sm">{dinnerTypes[t.ticket_type].label} · {t.guests.filter(g=>g.table_number!==null).length}/{t.guest_count} reserved</p></button>)}</div>
 {current&&<div className="space-y-4 rounded-xl border p-4"><h3 className="font-semibold">Selected test ticket</h3>
 <Button variant="outline" disabled={busy} onClick={()=>void run(()=>emailSandbox(current.id,false),"Test invitation accepted by email provider.")}>Send test invitation + sample receipt</Button>
 {current.guests.every(g=>g.table_number===null)?<><label className="block text-sm">Table<select className="ml-2 rounded-md border bg-background p-2" value={table} onChange={e=>{setTable(Number(e.target.value));setSeats([]);}}>{(current.ticket_type==="lecturer"?[1,2]:[3,4,5,6,7,8,9,10]).map(n=><option key={n} value={n}>{n}</option>)}</select></label><div className="grid grid-cols-4 gap-2 max-w-xs">{Array.from({length:8},(_,i)=>i+1).map(n=><Button key={n} variant={seats.includes(n)?"default":"outline"} disabled={booked.has(n)||busy} onClick={()=>setSeats(s=>s.includes(n)?s.filter(x=>x!==n):s.length<current.guest_count?[...s,n]:s)}>{n}</Button>)}</div><Button disabled={busy||seats.length!==current.guest_count} onClick={()=>void run(()=>reserveSandbox(current.id,table,seats),"Test seats confirmed.")}>Confirm {current.guest_count} test seats</Button></>:<div><p className="text-sm font-medium">Test reservation confirmed</p><Button variant="outline" disabled={busy} onClick={()=>void run(()=>emailSandbox(current.id,true),"Test confirmation accepted by email provider.")}>Send updated test tickets</Button></div>}
 <div className="space-y-2">{current.guests.map(g=><div key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-sm"><span>Sample Guest {g.guest_index} · {g.table_number?"Table "+g.table_number+" / seat "+g.seat_number:"unreserved"}{g.checked_in_at?" · admitted (test)":""}</span><Button size="sm" variant="outline" disabled={busy} onClick={async()=>{const r=await sandboxQr(current.id,g.id);if(r.error)setError(r.error);else{setQr(r.qr??"");setRaw(r.payload??"");setScanStatus("");}}}>Show test QR</Button></div>)}</div>
 {qr&&<div className="rounded-lg border p-3 text-center"><img src={qr} alt="Test-only QR pass" width={168} height={168} className="mx-auto bg-white p-2"/><p className="text-xs text-muted-foreground">Test only — invalid in the live scanner.</p></div>}
 </div>}
 <div className="space-y-3 rounded-xl border p-4"><h3 className="font-semibold">Test admission scanner</h3><Button variant="outline" onClick={()=>setCamera(c=>!c)}>{camera?"Close camera":"Open camera"}</Button>{camera&&<Scanner onScan={codes=>{if(codes[0]?.rawValue&&!busy)void scan(codes[0].rawValue);}} onError={()=>{setCamera(false);setError("Camera unavailable; paste the test payload.");}} constraints={{facingMode:"environment"}} formats={["qr_code"]} scanDelay={500}/>}<Input value={raw} onChange={e=>{setRaw(e.target.value);setScanStatus("");}} placeholder="Paste test QR payload" aria-label="Test QR payload"/><div className="flex gap-2"><Button variant="outline" disabled={busy||!raw} onClick={()=>void scan(raw)}>Check test QR</Button><Button disabled={busy||scanStatus!=="valid test pass"} onClick={()=>void scan(raw,true)}>Simulate admission</Button></div>{scanStatus&&<p role="status" className="font-medium text-sm">{scanStatus}</p>}</div>
 <div className="space-y-2 rounded-xl border p-4"><h3 className="font-semibold">Clear this sandbox</h3><p className="text-sm text-muted-foreground">Invalidate all of your sample passes and release only sample seats. Live data stays untouched.</p><Input value={confirmReset} onChange={e=>setConfirmReset(e.target.value)} placeholder="Type RESET SANDBOX"/><Button variant="destructive" disabled={busy||confirmReset!=="RESET SANDBOX"} onClick={()=>void run(async()=>{const r=await resetSandbox(confirmReset);if(r.ok){setSelected("");setQr("");setRaw("");setSeats([]);setScanStatus("");setConfirmReset("");setCamera(false);}return r;},"Sandbox cleared.")}>Reset sandbox</Button></div>
 {error&&<p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-600">{error}</p>}{message&&<p role="status" className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-600">{message}</p>}
 </section>;
}
