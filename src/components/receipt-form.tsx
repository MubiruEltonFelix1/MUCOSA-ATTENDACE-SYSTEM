"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Save, Send } from "lucide-react";
import { toast } from "sonner";
import { createReceipt } from "@/app/(dashboard)/receipts/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface ReceiptFormProps {
  initial?: {
    payer_name?: string;
    payer_email?: string;
    payer_phone?: string;
    membership_id?: string;
    description?: string;
    amount?: string;
    payment_method?: "cash" | "mobile_money" | "bank_transfer" | "other";
    payment_date?: string;
    notes?: string;
  };
  linkedMemberLabel?: string | null;
}

export function ReceiptForm({ initial, linkedMemberLabel }: ReceiptFormProps) {
  const router = useRouter();
  const isLinked = Boolean(linkedMemberLabel);

  const [values, setValues] = useState({
    payer_name: initial?.payer_name ?? "",
    payer_email: initial?.payer_email ?? "",
    payer_phone: initial?.payer_phone ?? "",
    membership_id: initial?.membership_id ?? "",
    description: initial?.description ?? "",
    amount: initial?.amount ?? "",
    payment_method: (initial?.payment_method ?? "cash") as "cash" | "mobile_money" | "bank_transfer" | "other",
    payment_date: initial?.payment_date ?? new Date().toISOString().slice(0, 10),
    notes: initial?.notes ?? "",
  });
  const [mode, setMode] = useState<"save" | "save_and_email">("save");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function set<K extends keyof typeof values>(key: K, value: (typeof values)[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const result = await createReceipt(
        {
          payer_name: values.payer_name,
          payer_email: values.payer_email,
          payer_phone: values.payer_phone,
          membership_id: values.membership_id,
          description: values.description,
          amount: values.amount === "" ? 0 : Number(values.amount),
          payment_method: values.payment_method,
          payment_date: values.payment_date,
          notes: values.notes,
        },
        mode
      );

      if (!result.ok) {
        setError(result.error ?? "Failed to create the receipt.");
        return;
      }

      if (result.emailError) {
        toast.warning(`Receipt ${result.receiptNumber} saved, but the email failed: ${result.emailError}`);
      } else if (mode === "save_and_email") {
        toast.success(`Receipt ${result.receiptNumber} created and emailed`);
      } else {
        toast.success(`Receipt ${result.receiptNumber} created`);
      }
      router.push("/receipts");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        {isLinked && (
          <div className="sm:col-span-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2.5 text-sm text-muted-foreground">
            Linked to member: <span className="font-mono font-semibold text-foreground">{linkedMemberLabel}</span>
          </div>
        )}

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="payer_name">Payer name</Label>
          <Input
            id="payer_name"
            placeholder="e.g. Akello Sarah"
            value={values.payer_name}
            onChange={(e) => set("payer_name", e.target.value)}
            required
            autoFocus
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="payer_email">Payer email (for e-receipt)</Label>
          <Input
            id="payer_email"
            type="email"
            placeholder="sarah.akello@example.com"
            value={values.payer_email}
            onChange={(e) => set("payer_email", e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="payer_phone">Payer phone</Label>
          <Input
            id="payer_phone"
            type="tel"
            placeholder="+256 700 000000"
            value={values.payer_phone}
            onChange={(e) => set("payer_phone", e.target.value)}
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="membership_id">Linked member (optional)</Label>
          <Input
            id="membership_id"
            placeholder="COMP-2025-0001 — links the receipt to a member"
            value={values.membership_id}
            onChange={(e) => set("membership_id", e.target.value)}
            disabled={isLinked}
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="description">Description / payment for</Label>
          <Input
            id="description"
            placeholder="e.g. Membership fee — 2025, T-shirt, Donation…"
            value={values.description}
            onChange={(e) => set("description", e.target.value)}
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="amount">Amount</Label>
          <Input
            id="amount"
            type="number"
            min="0"
            step="0.01"
            placeholder="e.g. 10000"
            value={values.amount}
            onChange={(e) => set("amount", e.target.value)}
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="payment_method">Payment method</Label>
          <Select
            value={values.payment_method}
            onValueChange={(v) => set("payment_method", v as typeof values.payment_method)}
          >
            <SelectTrigger id="payment_method">
              <SelectValue placeholder="Select method" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="cash">Cash</SelectItem>
              <SelectItem value="mobile_money">Mobile Money</SelectItem>
              <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
              <SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="payment_date">Payment date</Label>
          <Input
            id="payment_date"
            type="date"
            value={values.payment_date}
            onChange={(e) => set("payment_date", e.target.value)}
            required
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="notes">Notes (optional)</Label>
          <Textarea
            id="notes"
            rows={3}
            placeholder="Any extra details to print on the receipt…"
            value={values.notes}
            onChange={(e) => set("notes", e.target.value)}
          />
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="submit"
          variant="outline"
          className="flex-1"
          disabled={loading}
          onClick={() => setMode("save")}
        >
          {loading && mode === "save" ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          Save receipt
        </Button>
        <Button
          type="submit"
          className="flex-1"
          disabled={loading}
          onClick={() => setMode("save_and_email")}
        >
          {loading && mode === "save_and_email" ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4" />
          )}
          Save &amp; email receipt
        </Button>
      </div>

      <p className="text-center text-xs text-muted-foreground sm:text-left">
        Receipts are numbered automatically (RCPT-YYYY-NNNN). Emailing requires a payer email.
      </p>
    </form>
  );
}

export function CancelLink() {
  return (
    <Button asChild variant="ghost">
      <Link href="/receipts">Cancel</Link>
    </Button>
  );
}
