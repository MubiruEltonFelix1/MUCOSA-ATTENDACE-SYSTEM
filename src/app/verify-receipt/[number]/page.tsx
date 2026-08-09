import type { Metadata } from "next";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { BadgeCheck, ShieldAlert, ShieldQuestion } from "lucide-react";
import { formatDate, formatDateTime, formatMoney } from "@/lib/utils";
import { BrandMark } from "@/components/brand-mark";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Verify receipt",
  description: "Verify that a receipt was officially issued.",
};

interface VerifyReceiptResult {
  valid: boolean;
  receipt_number: string | null;
  payer_name: string | null;
  description: string | null;
  amount: number | null;
  payment_method: string | null;
  payment_date: string | null;
  issued_at: string | null;
  currency: string | null;
}

const METHOD_LABELS: Record<string, string> = {
  cash: "Cash",
  mobile_money: "Mobile Money",
  bank_transfer: "Bank Transfer",
  other: "Other",
};

export default async function VerifyReceiptPage({
  params,
}: {
  params: Promise<{ number: string }>;
}) {
  const { number } = await params;
  const receiptNumber = decodeURIComponent(number);

  let result: VerifyReceiptResult | null = null;
  let queryError = false;

  try {
    const supabase = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
    const { data } = await supabase.rpc("verify_receipt", {
      p_receipt_number: receiptNumber,
    });
    result = (data?.[0] as VerifyReceiptResult | undefined) ?? null;
  } catch {
    queryError = true;
  }

  const valid = !queryError && result?.valid === true;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(50%_40%_at_50%_-10%,hsl(var(--primary)/0.08),transparent)]"
      />

      <div className="mb-8 flex flex-col items-center gap-3">
        <BrandMark className="size-12 rounded-2xl [&>svg]:size-6" />
        <p className="text-sm font-medium text-muted-foreground">Receipt Verification</p>
      </div>

      {queryError ? (
        <Card className="w-full max-w-md">
          <CardContent className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <ShieldQuestion className="size-12 text-amber-500" />
            <h1 className="text-xl font-semibold">Verification unavailable</h1>
            <p className="text-sm text-muted-foreground">
              The verification service is temporarily unavailable. Please try again in a moment.
            </p>
          </CardContent>
        </Card>
      ) : !valid || !result ? (
        <Card className="w-full max-w-md">
          <CardContent className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <div className="flex size-14 items-center justify-center rounded-full bg-red-500/10">
              <ShieldAlert className="size-8 text-red-500" />
            </div>
            <h1 className="text-xl font-semibold">Invalid Receipt</h1>
            <p className="text-sm text-muted-foreground">
              No officially issued receipt matches this number. If someone gave
              you this as proof of payment, do not accept it — contact the
              association directly.
            </p>
            <p className="mt-2 rounded-lg bg-muted px-3 py-1.5 font-mono text-xs text-muted-foreground">
              {receiptNumber}
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card className="w-full max-w-md">
          <CardContent className="px-6 py-8">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="flex size-14 items-center justify-center rounded-full bg-emerald-500/10">
                <BadgeCheck className="size-8 text-emerald-500" />
              </div>
              <div>
                <h1 className="text-xl font-semibold">Official Receipt</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  This receipt was officially issued by the association.
                </p>
              </div>
            </div>

            <div className="mt-6 divide-y divide-border rounded-xl border border-border">
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-sm text-muted-foreground">Receipt Number</span>
                <span className="font-mono text-sm font-semibold">{result.receipt_number}</span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-sm text-muted-foreground">Issued To</span>
                <span className="text-sm font-medium">{result.payer_name}</span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-sm text-muted-foreground">Description</span>
                <span className="text-sm font-medium">{result.description}</span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-sm text-muted-foreground">Amount</span>
                <span className="text-sm font-semibold">
                  {formatMoney(Number(result.amount ?? 0), result.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-sm text-muted-foreground">Payment Method</span>
                <span className="text-sm font-medium">
                  {METHOD_LABELS[result.payment_method ?? ""] ?? result.payment_method}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-sm text-muted-foreground">Payment Date</span>
                <span className="text-sm font-medium">{formatDate(result.payment_date)}</span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-sm text-muted-foreground">Issued At</span>
                <span className="text-sm font-medium">{formatDateTime(result.issued_at)}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
