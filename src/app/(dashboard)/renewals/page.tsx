import Link from "next/link";
import { CalendarClock, RefreshCcw, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { memberSearchFilter } from "@/lib/member-query";
import { nextMembershipYear } from "@/lib/membership-id";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { MemberSearch } from "@/components/member-search";
import { RenewalsTable } from "@/components/renewals-table";
import { Button } from "@/components/ui/button";
import type { Member } from "@/lib/types";

export const metadata = { title: "Renewals" };

const PER_PAGE = 10;

export default async function RenewalsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const params = await searchParams;
  const query = (params.q ?? "").trim().slice(0, 120);
  const page = Math.max(1, parseInt(params.page ?? "1", 10) || 1);
  const nextYear = nextMembershipYear();

  const supabase = await createClient();

  let dueRequest = supabase
    .from("members")
    .select("*", { count: "exact" })
    .lt("membership_year", nextYear);
  const filter = memberSearchFilter(query);
  if (filter) dueRequest = dueRequest.or(filter);

  const [
    { count: total },
    { count: renewed },
    dueResult,
  ] = await Promise.all([
    supabase.from("members").select("id", { count: "exact", head: true }),
    supabase
      .from("members")
      .select("id", { count: "exact", head: true })
      .eq("membership_year", nextYear),
    dueRequest
      .order("created_at", { ascending: false })
      .range((page - 1) * PER_PAGE, (page - 1) * PER_PAGE + PER_PAGE - 1),
  ]);

  const members = (dueResult.data ?? []) as Member[];
  const dueCount = dueResult.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(dueCount / PER_PAGE));
  const currentPage = Math.min(page, totalPages);

  const pageQuery = (value: number) =>
    new URLSearchParams({
      ...(query ? { q: query } : {}),
      page: String(value),
    }).toString();

  return (
    <>
      <PageHeader
        title="Renewals"
        description={`Membership year ${nextYear} — renew members who have paid for the new year.`}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Total Members" value={total ?? 0} icon={Users} hint="All time" />
        <StatCard
          label={`Renewed for ${nextYear}`}
          value={renewed ?? 0}
          icon={CalendarClock}
          hint="Already paid for the new year"
        />
        <StatCard
          label="Due for Renewal"
          value={dueCount}
          icon={RefreshCcw}
          hint="Not yet renewed"
        />
      </div>

      <div className="mb-4 mt-6">
        <MemberSearch />
      </div>

      <RenewalsTable members={members} nextYear={nextYear} dueCount={dueCount} />

      {dueCount > PER_PAGE && (
        <div className="mt-4 flex items-center justify-between gap-4">
          <p className="text-xs text-muted-foreground">
            Page {currentPage} of {totalPages} · showing {(currentPage - 1) * PER_PAGE + 1}–
            {Math.min(currentPage * PER_PAGE, dueCount)} of {dueCount}
          </p>
          <div className="flex items-center gap-2">
            {currentPage > 1 && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/renewals?${pageQuery(currentPage - 1)}`}>Previous</Link>
              </Button>
            )}
            {currentPage < totalPages && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/renewals?${pageQuery(currentPage + 1)}`}>Next</Link>
              </Button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
