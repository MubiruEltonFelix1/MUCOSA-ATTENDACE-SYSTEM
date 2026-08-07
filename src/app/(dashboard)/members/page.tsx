import Link from "next/link";
import { Download, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { memberSearchFilter } from "@/lib/member-query";
import { PageHeader } from "@/components/page-header";
import { MemberSearch } from "@/components/member-search";
import { MembersTable } from "@/components/members-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Member } from "@/lib/types";

export const metadata = { title: "Members" };

const PER_PAGE = 10;

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const params = await searchParams;
  const query = (params.q ?? "").trim().slice(0, 120);
  const page = Math.max(1, parseInt(params.page ?? "1", 10) || 1);

  const supabase = await createClient();

  let request = supabase.from("members").select("*", { count: "exact" });

  const filter = memberSearchFilter(query);
  if (filter) {
    request = request.or(filter);
  }

  const from = (page - 1) * PER_PAGE;
  const { data, count } = await request
    .order("created_at", { ascending: false })
    .range(from, from + PER_PAGE - 1);

  const members = (data ?? []) as Member[];
  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const currentPage = Math.min(page, totalPages);

  const pageQuery = (value: number) =>
    new URLSearchParams({
      ...(query ? { q: query } : {}),
      page: String(value),
    }).toString();

  const exportHref = `/api/members/export${query ? `?q=${encodeURIComponent(query)}` : ""}`;

  return (
    <>
      <PageHeader
        title="Members"
        description={`${total.toLocaleString()} member${total === 1 ? "" : "s"} registered`}
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="outline">
              <Link href={exportHref} title="Export the current search results as CSV">
                <Download className="size-4" /> Export CSV
              </Link>
            </Button>
            <Button asChild>
              <Link href="/members/new">
                <UserPlus className="size-4" /> Register member
              </Link>
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <MemberSearch />
        {query && (
          <p className="text-sm text-muted-foreground">
            Results for <span className="font-medium text-foreground">“{query}”</span>
          </p>
        )}
      </div>

      <Card>
        <CardContent className="p-0 pt-0">
          <MembersTable members={members} />

          {total > PER_PAGE && (
            <div className="flex items-center justify-between gap-4 border-t border-border px-4 py-3">
              <p className="text-xs text-muted-foreground">
                Page {currentPage} of {totalPages} · showing {(currentPage - 1) * PER_PAGE + 1}–
                {Math.min(currentPage * PER_PAGE, total)} of {total}
              </p>
              <div className="flex items-center gap-2">
                {currentPage > 1 && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/members?${pageQuery(currentPage - 1)}`}>Previous</Link>
                  </Button>
                )}
                {currentPage < totalPages && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/members?${pageQuery(currentPage + 1)}`}>Next</Link>
                  </Button>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
