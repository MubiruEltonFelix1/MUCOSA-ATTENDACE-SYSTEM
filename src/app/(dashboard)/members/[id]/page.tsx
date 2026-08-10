import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, CalendarDays, Coins, CreditCard, Mail, Phone, ReceiptText, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import { buildCardData } from "@/lib/member-card";
import { generateCardPng } from "@/lib/cards/generate";
import { formatDate, formatDateTime, formatMoney } from "@/lib/utils";
import { verifyUrl } from "@/lib/qr";
import { PageHeader } from "@/components/page-header";
import { MemberStatusBadge } from "@/components/member-status-badge";
import { MemberDetailActions } from "@/components/member-detail-actions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Member, Receipt } from "@/lib/types";

export const metadata = { title: "Member details" };

export default async function MemberDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: memberData } = await supabase
    .from("members")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  const member = (memberData as Member | null) ?? null;
  if (!member) notFound();

  const [settings, emailHistoryRes, receiptsRes] = await Promise.all([
    getSettings(),
    supabase
      .from("email_history")
      .select("id, sent_at, status, error")
      .eq("member_id", id)
      .order("sent_at", { ascending: false })
      .limit(5),
    supabase
      .from("receipts")
      .select("*")
      .eq("member_id", id)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const emailHistory = (emailHistoryRes.data ?? []) as {
    id: string;
    sent_at: string;
    status: "sent" | "failed";
    error: string | null;
  }[];

  const receipts = (receiptsRes.data ?? []) as Receipt[];

  // Render the card once, server-side, for the preview image.
  let cardPreview: string | null = null;
  try {
    const cardData = await buildCardData(member, settings);
    const png = await generateCardPng(cardData);
    cardPreview = `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    cardPreview = null;
  }

  const details: { label: string; value: React.ReactNode; icon: React.ReactNode }[] = [
    { label: "Full name", value: member.full_name, icon: <UserRound className="size-4" /> },
    {
      label: "Registration number",
      value: member.registration_number,
      icon: <BadgeCheck className="size-4" />,
    },
    { label: "Membership ID", value: member.membership_id, icon: <CreditCard className="size-4" /> },
    {
      label: "Verification code",
      value: member.verify_code ? (
        <span className="font-mono tracking-[0.25em]">{member.verify_code}</span>
      ) : (
        "—"
      ),
      icon: <ShieldCheck className="size-4" />,
    },
    {
      label: "Fee status",
      value: member.fee_exempt ? (
        <span className="font-medium text-sky-700 dark:text-sky-400">
          Fee exempt — {member.fee_exempt_reason || "not specified"}
        </span>
      ) : (
        "Standard"
      ),
      icon: <Coins className="size-4" />,
    },
    { label: "Email", value: member.email, icon: <Mail className="size-4" /> },
    { label: "Phone", value: member.phone_number, icon: <Phone className="size-4" /> },
    { label: "Payment date", value: formatDate(member.payment_date), icon: <CalendarDays className="size-4" /> },
  ];

  return (
    <>
      <PageHeader
        title={member.full_name}
        description={
          <span className="inline-flex items-center gap-2">
            <span className="font-mono text-xs">{member.membership_id}</span>
            <MemberStatusBadge status={member.status} />
          </span>
        }
        actions={
          <Button asChild variant="ghost" className="text-muted-foreground">
            <Link href="/members">
              <ArrowLeft className="size-4" /> Back to members
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Member details</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border">
              {details.map((d) => (
                <div key={d.label} className="flex items-center justify-between gap-4 py-3">
                  <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
                    {d.icon}
                    {d.label}
                  </div>
                  <div className="text-right text-sm font-medium">{d.value}</div>
                </div>
              ))}
              <div className="flex items-center justify-between gap-4 py-3">
                <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
                  <CalendarDays className="size-4" />
                  Membership year
                </div>
                <div className="text-right text-sm font-medium">{member.membership_year}</div>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
                  <CreditCard className="size-4" />
                  Card generated
                </div>
                <div className="text-right text-sm font-medium">
                  {member.card_generated_at ? formatDateTime(member.card_generated_at) : "Not yet"}
                </div>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
                  <Mail className="size-4" />
                  Date added
                </div>
                <div className="text-right text-sm font-medium">{formatDateTime(member.created_at)}</div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Email history</CardTitle>
            </CardHeader>
            <CardContent>
              {emailHistory.length > 0 ? (
                <div className="space-y-3">
                  {emailHistory.map((e) => (
                    <div
                      key={e.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium">
                          {e.status === "sent" ? "Membership card emailed" : "Email failed"}
                        </p>
                        <p className="text-xs text-muted-foreground">{formatDateTime(e.sent_at)}</p>
                        {e.error && (
                          <p className="mt-1 break-words text-xs text-destructive">{e.error}</p>
                        )}
                      </div>
                      <Badge
                        variant={e.status === "sent" ? "default" : "destructive"}
                        className={
                          e.status === "sent"
                            ? "shrink-0 bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-400"
                            : "shrink-0"
                        }
                      >
                        {e.status === "sent" ? "Sent" : "Failed"}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No emails have been sent to this member yet.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base">Receipts</CardTitle>
              <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
                <Link href={`/receipts/new?member=${member.id}`}>
                  <ReceiptText className="size-4" /> Issue receipt
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {receipts.length > 0 ? (
                <div className="divide-y divide-border">
                  {receipts.map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold">{r.receipt_number}</p>
                        <p className="truncate text-xs text-muted-foreground">{r.description}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="text-sm font-semibold tabular-nums">
                          {formatMoney(Number(r.amount), settings.currency)}
                        </span>
                        <span className="text-xs text-muted-foreground">{formatDate(r.payment_date)}</span>
                        <div className="flex items-center gap-1">
                          <Button asChild variant="ghost" size="sm" className="size-8 p-0">
                            <a href={`/api/receipts/${r.id}/file?format=pdf`} aria-label={`Download ${r.receipt_number} PDF`}>
                              <span className="text-xs font-medium">PDF</span>
                            </a>
                          </Button>
                          <Button asChild variant="ghost" size="sm" className="size-8 p-0">
                            <a href={`/api/receipts/${r.id}/file?format=png`} aria-label={`Download ${r.receipt_number} PNG`}>
                              <span className="text-xs font-medium">PNG</span>
                            </a>
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No receipts issued for this member yet.
                </p>
              )}
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={`/receipts/new?member=${member.id}`}>
                <ReceiptText className="size-4" /> Issue receipt
              </Link>
            </Button>
            <MemberDetailActions member={member} />
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <Card className="overflow-hidden">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Membership card</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {cardPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={cardPreview}
                  alt={`Membership card for ${member.full_name}`}
                  className="w-full rounded-xl border border-border shadow-sm"
                />
              ) : (
                <div className="flex aspect-[1050/660] w-full items-center justify-center rounded-xl border border-dashed text-sm text-muted-foreground">
                  Card preview unavailable
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                Verification link:{" "}
                <a
                  href={verifyUrl(member.membership_id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-all font-mono text-primary hover:underline"
                >
                  {verifyUrl(member.membership_id)}
                </a>
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
