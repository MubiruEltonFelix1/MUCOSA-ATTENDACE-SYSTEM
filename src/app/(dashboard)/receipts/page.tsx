import Link from "next/link";
import { PlusCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { memberSearchFilter } from "@/lib/member-query";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/page-header";
import { MemberSearch } from "@/components/member-search";
import { ReceiptsTable } from "@/components/receipts-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Receipt } from "@/lib/types";

export const metadata = { title: "Receipts" };

const PER_PAGE = 10;

export default async function ReceiptsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const params = await searchParams;
  const query = (params.q ?? "").trim().slice(0, 120);
  const page = Math.max(1, parseInt(params.page ?? "1", 10) || 1);

  const supabase = await createClient();
  const settings = await getSettings();

  let request = supabase
    .from("receipts")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false });

  const filter = memberSearchFilter(query);
  if (filter) {
    request = request.or(filter);
  }

  const from = (page - 1) * PER_PAGE;
  const { data, count } = await request.range(from, from + PER_PAGE - 1);

  const receipts = (data ?? []) as Receipt[];
  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const currentPage = Math.min(page, totalPages);

  const pageQuery = (value: number) =>
    new URLSearchParams({
      ...(query ? { q: query } : {}),
      page: String(value),
    }).toString();

  return (
    <>
      <PageHeader
        title="Receipts"
        description={`${total.toLocaleString()} e-receipt${total === 1 ? "" : "s"} issued`}
        actions={
          <Button asChild>
            <Link href="/receipts/new">
              <PlusCircle className="size-4" /> Issue receipt
            </Link>
          </Button>
        }
      />

      <div className="mb-4">
        <MemberSearch />
      </div>

      <Card>
        <CardContent className="p-0">
          <ReceiptsTable receipts={receipts} currency={settings.currency} />

          {total > PER_PAGE && (
            <div className="flex items-center justify-between gap-4 border-t border-border px-4 py-3">
              <p className="text-xs text-muted-foreground">
                Page {currentPage} of {totalPages} · showing {(currentPage - 1) * PER_PAGE + 1}–
                {Math.min(currentPage * PER_PAGE, total)} of {total}
              </p>
              <div className="flex items-center gap-2">
                {currentPage > 1 && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/receipts?${pageQuery(currentPage - 1)}`}>Previous</Link>
                  </Button>
                )}
                {currentPage < totalPages && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/receipts?${pageQuery(currentPage + 1)}`}>Next</Link>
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
