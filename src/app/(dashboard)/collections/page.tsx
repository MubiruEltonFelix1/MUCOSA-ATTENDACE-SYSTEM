import { Banknote, CalendarDays, ReceiptText, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import { formatMoney } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { MonthlyCollectionsChart } from "@/components/collections-charts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PaymentMethod } from "@/lib/types";

export const metadata = { title: "Collections" };

const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  mobile_money: "Mobile Money",
  bank_transfer: "Bank Transfer",
  other: "Other",
};

export default async function CollectionsPage() {
  const supabase = await createClient();
  const settings = await getSettings();

  const [statsRes, methodsRes, monthlyRes] = await Promise.all([
    supabase.rpc("collection_stats"),
    supabase.rpc("collections_by_method"),
    supabase.rpc("monthly_collections"),
  ]);

  const stats = (statsRes.data?.[0] ?? {
    total_amount: 0,
    month_amount: 0,
    year_amount: 0,
    receipt_count: 0,
  }) as { total_amount: number; month_amount: number; year_amount: number; receipt_count: number };

  const methods = (methodsRes.data ?? []) as {
    payment_method: PaymentMethod;
    receipt_count: number;
    total_amount: number;
  }[];

  const monthly = ((monthlyRes.data ?? []) as { month: string; total: number }[]).map((d) => ({
    month: d.month,
    total: Number(d.total),
  }));

  const currency = settings.currency;

  return (
    <>
      <PageHeader
        title="Collections"
        description="How much the association has collected, by receipt — reconciliation for the finance secretary. Counts only money actually recorded: fee-exempt members (executives, patrons, honorary) are not charged."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Collected"
          value={formatMoney(Number(stats.total_amount), currency)}
          icon={Wallet}
          hint="All time"
        />
        <StatCard
          label="This Month"
          value={formatMoney(Number(stats.month_amount), currency)}
          icon={CalendarDays}
          hint="Current calendar month"
        />
        <StatCard
          label="This Year"
          value={formatMoney(Number(stats.year_amount), currency)}
          icon={Banknote}
          hint="By payment date"
        />
        <StatCard
          label="Receipts Issued"
          value={stats.receipt_count}
          icon={ReceiptText}
          hint="Total e-receipts"
        />
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="text-base">Collections per month</CardTitle>
            <p className="text-sm text-muted-foreground">Last 12 months, by payment date</p>
          </CardHeader>
          <CardContent>
            <MonthlyCollectionsChart data={monthly} currency={currency} />
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="text-base">By payment method</CardTitle>
            <p className="text-sm text-muted-foreground">For reconciliation against cash, MoMo and bank</p>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Method</TableHead>
                    <TableHead className="text-right">Receipts</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {methods.map((m) => (
                    <TableRow key={m.payment_method}>
                      <TableCell className="font-medium">
                        {METHOD_LABELS[m.payment_method] ?? m.payment_method}
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground">
                        {m.receipt_count}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatMoney(Number(m.total_amount), currency)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
