import { CalendarDays, CreditCard, Mail, UserPlus, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { MembershipStats } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { MonthlyChart, DailyChart } from "@/components/membership-charts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Analytics" };

export default async function AnalyticsPage() {
  const supabase = await createClient();

  const [{ data: statsData }, { data: monthlyData }, { data: dailyData }] =
    await Promise.all([
      supabase.rpc("membership_stats"),
      supabase.rpc("monthly_registrations"),
      supabase.rpc("daily_registrations"),
    ]);

  const stats = (statsData?.[0] ?? {
    total: 0,
    added_today: 0,
    added_this_month: 0,
    cards_generated: 0,
    emails_sent: 0,
  }) as MembershipStats;

  const monthly = ((monthlyData ?? []) as { month: string; count: number }[]).map((d) => ({
    month: d.month,
    count: Number(d.count),
  }));
  const daily = ((dailyData ?? []) as { day: string; count: number }[]).map((d) => ({
    day: d.day,
    count: Number(d.count),
  }));

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Membership growth and activity over time."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total Members" value={stats.total} icon={Users} hint="All time" />
        <StatCard label="Added Today" value={stats.added_today} icon={UserPlus} hint="Since midnight" />
        <StatCard label="Added This Month" value={stats.added_this_month} icon={CalendarDays} hint="Current month" />
        <StatCard label="Cards Generated" value={stats.cards_generated} icon={CreditCard} hint="PNG & PDF" />
        <StatCard label="Emails Sent" value={stats.emails_sent} icon={Mail} hint="Successful sends" />
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="text-base">New members per month</CardTitle>
            <p className="text-sm text-muted-foreground">Last 12 months</p>
          </CardHeader>
          <CardContent>
            <MonthlyChart data={monthly} />
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="text-base">Daily registrations</CardTitle>
            <p className="text-sm text-muted-foreground">Last 30 days</p>
          </CardHeader>
          <CardContent>
            <DailyChart data={daily} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
