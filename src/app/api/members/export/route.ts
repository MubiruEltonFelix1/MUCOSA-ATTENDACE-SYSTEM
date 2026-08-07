import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { memberSearchFilter, toCsv } from "@/lib/member-query";
import type { Member } from "@/lib/types";

/**
 * GET /api/members/export?q=...
 * Downloads all members (honoring the current search) as a CSV file.
 * Requires an admin session.
 */
export async function GET(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const query = new URL(request.url).searchParams.get("q") ?? "";

  let request_ = supabase
    .from("members")
    .select("*")
    .order("created_at", { ascending: false });
  const filter = memberSearchFilter(query);
  if (filter) {
    request_ = request_.or(filter);
  }

  const { data, error } = await request_;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const members = (data ?? []) as Member[];
  const csv = toCsv(members, [
    { header: "Full Name", key: "full_name" },
    { header: "Registration Number", key: "registration_number" },
    { header: "Email", key: "email" },
    { header: "Phone Number", key: "phone_number" },
    { header: "Membership ID", key: "membership_id" },
    { header: "Payment Date", key: "payment_date" },
    { header: "Membership Year", key: "membership_year" },
    { header: "Status", key: "status" },
    { header: "Date Added", key: "created_at" },
    { header: "Card Generated At", key: "card_generated_at" },
  ]);

  const filename = `members-export-${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      // BOM (\uFEFF) so Excel opens UTF-8 names correctly.
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
