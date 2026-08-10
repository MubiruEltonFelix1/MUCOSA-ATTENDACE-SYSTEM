import Link from "next/link";
import {
  CalendarDays,
  CreditCard,
  Mail,
  UserPlus,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { MembershipStats } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { MemberStatusBadge } from "@/components/member-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const supabase = await createClient();

  const [{ data: statsData }, { data: recent }] = await Promise.all([
    supabase.rpc("membership_stats"),
    supabase
      .from("members")
      .select("id, full_name, membership_id, payment_date, status, created_at")
      .order("created_at", { ascending: false })
      .limit(6),
  ]);

  const stats = (statsData?.[0] ?? {
    total: 0,
    added_today: 0,
    added_this_month: 0,
    cards_generated: 0,
    emails_sent: 0,
  }) as MembershipStats;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="An overview of your membership activity."
        actions={
          <Button asChild>
            <Link href="/members/new">
              <UserPlus className="size-4" /> Register member
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total Members" value={stats.total} icon={Users} hint="All time" />
        <StatCard label="Added Today" value={stats.added_today} icon={UserPlus} hint="Since midnight" />
        <StatCard label="Added This Month" value={stats.added_this_month} icon={CalendarDays} hint="Current calendar month" />
        <StatCard label="Cards Generated" value={stats.cards_generated} icon={CreditCard} hint="PNG & PDF" />
        <StatCard label="Emails Sent" value={stats.emails_sent} icon={Mail} hint="Successful sends" />
      </div>

      <Card className="mt-8">
        <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-base">Recently added members</CardTitle>
          <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
            <Link href="/members">View all</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {recent && recent.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Membership ID</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Payment Date</TableHead>
                    <TableHead>Date Added</TableHead>
                    <TableHead className="text-right">View</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recent.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="font-medium">{m.full_name}</TableCell>
                      <TableCell className="font-mono text-xs">{m.membership_id}</TableCell>
                      <TableCell>
                        <MemberStatusBadge status={m.status} />
                      </TableCell>
                      <TableCell>{formatDate(m.payment_date)}</TableCell>
                      <TableCell>{formatDate(m.created_at)}</TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
                          <Link href={`/members/${m.id}`}>View</Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <Users className="size-8 text-muted-foreground/50" />
              <p className="text-sm font-medium">No members yet</p>
              <p className="text-sm text-muted-foreground">
                Register your first member to get started.
              </p>
              <Button asChild size="sm" className="mt-2">
                <Link href="/members/new">
                  <UserPlus className="size-4" /> Register member
                </Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
