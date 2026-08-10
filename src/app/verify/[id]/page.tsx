import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, ShieldAlert, ShieldQuestion } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";
import { BrandMark } from "@/components/brand-mark";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Verify membership",
  description: "Verify a Computing Association membership.",
};

interface VerifyResult {
  valid: boolean;
  full_name: string | null;
  registration_number: string | null;
  membership_id: string | null;
  payment_date: string | null;
  status: string | null;
  verify_code: string | null;
}

interface PublicVerifyResult {
  valid: boolean;
  status: string | null;
}

export default async function VerifyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const membershipId = decodeURIComponent(id);

  // Hybrid: anonymous scans get a verdict only (no PII); signed-in admins
  // get the full record + verify code for the card-comparison check.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isAdmin = Boolean(user);

  let result: VerifyResult | null = null;
  let publicResult: PublicVerifyResult | null = null;
  let queryError = false;

  try {
    const { data } = await supabase.rpc(
      isAdmin ? "verify_membership" : "verify_membership_public",
      { p_membership_id: membershipId }
    );
    if (isAdmin) {
      result = (data?.[0] as VerifyResult | undefined) ?? null;
    } else {
      publicResult = (data?.[0] as PublicVerifyResult | undefined) ?? null;
    }
  } catch {
    queryError = true;
  }

  const valid = !queryError && (isAdmin ? result?.valid : publicResult?.valid) === true;
  const active = valid && (result?.status ?? publicResult?.status) === "active";

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(50%_40%_at_50%_-10%,hsl(var(--primary)/0.08),transparent)]"
      />

      <div className="mb-8 flex flex-col items-center gap-3">
        <BrandMark className="size-12 rounded-2xl [&>svg]:size-6" />
        <p className="text-sm font-medium text-muted-foreground">
          Membership Verification
        </p>
      </div>

      {queryError ? (
        <Card className="w-full max-w-md">
          <CardContent className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <ShieldQuestion className="size-12 text-amber-500" />
            <h1 className="text-xl font-semibold">Verification unavailable</h1>
            <p className="text-sm text-muted-foreground">
              The verification service is temporarily unavailable. Please try
              again in a moment.
            </p>
          </CardContent>
        </Card>
      ) : !valid ? (
        <Card className="w-full max-w-md">
          <CardContent className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <div className="flex size-14 items-center justify-center rounded-full bg-red-500/10">
              <ShieldAlert className="size-8 text-red-500" />
            </div>
            <h1 className="text-xl font-semibold">Invalid Membership</h1>
            <p className="text-sm text-muted-foreground">
              No active record matches the scanned membership ID. If you believe
              this is an error, contact the association.
            </p>
            <p className="mt-2 rounded-lg bg-muted px-3 py-1.5 font-mono text-xs text-muted-foreground">
              {membershipId}
            </p>
          </CardContent>
        </Card>
      ) : !isAdmin ? (
        /* Public (anonymous) verdict — no personal information. */
        <Card className="w-full max-w-md">
          <CardContent className="px-6 py-8">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="flex size-14 items-center justify-center rounded-full bg-emerald-500/10">
                <BadgeCheck className="size-8 text-emerald-500" />
              </div>
              <div>
                <h1 className="text-xl font-semibold">
                  {active ? "Valid Member" : "Membership Inactive"}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  This card is registered with the association.
                </p>
              </div>
            </div>

            <div className="mt-6 divide-y divide-border rounded-xl border border-border">
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-sm text-muted-foreground">Membership ID</span>
                <span className="font-mono text-sm font-semibold">{membershipId}</span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-sm text-muted-foreground">Membership Status</span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    active
                      ? "bg-emerald-500/15 text-emerald-600"
                      : "bg-amber-500/15 text-amber-600"
                  }`}
                >
                  <span
                    className={`size-1.5 rounded-full ${active ? "bg-emerald-500" : "bg-amber-500"}`}
                  />
                  {active ? "Active" : "Inactive"}
                </span>
              </div>
            </div>

            <p className="mt-4 rounded-lg bg-muted px-3 py-2 text-center text-xs text-muted-foreground">
              Detailed verification is restricted to association administrators.
            </p>
          </CardContent>
        </Card>
      ) : (
        /* Admin (authenticated) — full record + verify code. */
        <Card className="w-full max-w-md">
          <CardContent className="px-6 py-8">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="flex size-14 items-center justify-center rounded-full bg-emerald-500/10">
                <BadgeCheck className="size-8 text-emerald-500" />
              </div>
              <div>
                <h1 className="text-xl font-semibold">
                  {active ? "Valid Member" : "Membership Inactive"}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  This membership was verified on{" "}
                  {new Intl.DateTimeFormat("en", {
                    dateStyle: "full",
                  }).format(new Date())}
                </p>
              </div>
            </div>

            <div className="mt-6 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
              <p className="text-sm font-medium text-amber-700 dark:text-amber-400">
                Check before accepting this card
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                The name and the 6-character code below must match the card
                being presented. If either differs, the card is forged.
              </p>
            </div>

            <div className="mt-4 divide-y divide-border rounded-xl border border-border">
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-sm text-muted-foreground">Name</span>
                <span className="text-sm font-semibold">{result?.full_name}</span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-sm text-muted-foreground">Verify Code</span>
                <span className="rounded-lg bg-primary/10 px-3 py-1 font-mono text-lg font-bold tracking-[0.3em] text-primary">
                  {result?.verify_code ?? "------"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-sm text-muted-foreground">Registration No.</span>
                <span className="text-sm font-medium">{result?.registration_number}</span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-sm text-muted-foreground">Membership ID</span>
                <span className="font-mono text-sm font-semibold">{result?.membership_id}</span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-sm text-muted-foreground">Payment Date</span>
                <span className="text-sm font-medium">{formatDate(result?.payment_date)}</span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-sm text-muted-foreground">Membership Status</span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    active
                      ? "bg-emerald-500/15 text-emerald-600"
                      : "bg-amber-500/15 text-amber-600"
                  }`}
                >
                  <span
                    className={`size-1.5 rounded-full ${active ? "bg-emerald-500" : "bg-amber-500"}`}
                  />
                  {active ? "Active" : "Inactive"}
                </span>
              </div>
            </div>

            <div className="mt-4 text-center">
              <Button asChild variant="outline" size="sm">
                <Link href="/dashboard">Back to dashboard</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
