import { getCurrentAdmin, isSuperAdmin } from "@/lib/admins";
import { DinnerModeWorkspace } from "@/components/dinner-mode-workspace";
import { listDinnerTickets } from "./actions";
export const metadata = { title: "MUCOSA Dinner Tickets" };
export default async function DinnerTicketsPage() {
  const admin = await getCurrentAdmin();
  if (!admin?.is_active) return <p className="rounded-xl border p-5">Only active administrators may access Dinner Tickets.</p>;
  const canIssue = isSuperAdmin(admin);
  const initial = canIssue ? await listDinnerTickets() : {tickets:[], error:undefined};
  return <DinnerModeWorkspace canIssue={canIssue} initialTickets={initial.tickets} initialError={initial.error}/>;
}
