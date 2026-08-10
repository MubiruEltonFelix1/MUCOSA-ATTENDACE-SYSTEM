"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Mail, Save, Send } from "lucide-react";
import { toast } from "sonner";
import { createMember, updateMember } from "@/app/(dashboard)/members/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface MemberFormValues {
  full_name: string;
  registration_number: string;
  email: string;
  phone_number: string;
  payment_date?: string;
  status?: "active" | "inactive";
  fee_exempt?: boolean;
  fee_exempt_reason?: string | null;
}

interface MemberFormProps {
  mode: "create" | "edit";
  memberId?: string;
  initialValues?: MemberFormValues;
  onSuccess?: () => void;
}

export function MemberForm({ mode, memberId, initialValues, onSuccess }: MemberFormProps) {
  const router = useRouter();
  const isEdit = mode === "edit";

  const [values, setValues] = useState<MemberFormValues>(
    initialValues ?? {
      full_name: "",
      registration_number: "",
      email: "",
      phone_number: "",
      payment_date: new Date().toISOString().slice(0, 10),
      status: "active",
      fee_exempt: false,
      fee_exempt_reason: null,
    }
  );
  const [submitMode, setSubmitMode] = useState<"save" | "save_and_email">("save");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function set<K extends keyof MemberFormValues>(key: K, value: MemberFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const base = {
      full_name: values.full_name,
      registration_number: values.registration_number,
      email: values.email,
      phone_number: values.phone_number,
    };

    try {
      if (isEdit && memberId) {
        const result = await updateMember(memberId, {
          ...base,
          payment_date: values.payment_date ?? new Date().toISOString().slice(0, 10),
          status: values.status ?? "active",
          fee_exempt: values.fee_exempt ?? false,
          fee_exempt_reason: values.fee_exempt_reason ?? null,
        });
        if (!result.ok) {
          setError(result.error ?? "Failed to save changes.");
          return;
        }
        toast.success("Member updated");
        onSuccess?.();
        router.refresh();
      } else {
        const result = await createMember(base, submitMode);
        if (!result.ok) {
          setError(result.error ?? "Failed to register member.");
          return;
        }
        if (result.emailError) {
          toast.warning(`Member saved, but the email failed to send: ${result.emailError}`);
        } else if (submitMode === "save_and_email") {
          toast.success(`Member registered and card emailed to ${values.email}`);
        } else {
          toast.success("Member registered");
        }
        router.push(`/members/${result.memberId}`);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="full_name">Full name</Label>
          <Input
            id="full_name"
            placeholder="e.g. Akello Sarah"
            value={values.full_name}
            onChange={(e) => set("full_name", e.target.value)}
            required
            autoFocus
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="registration_number">Registration number</Label>
          <Input
            id="registration_number"
            placeholder="e.g. 2024/BCS/0142"
            value={values.registration_number}
            onChange={(e) => set("registration_number", e.target.value)}
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="phone_number">Phone number</Label>
          <Input
            id="phone_number"
            type="tel"
            placeholder="e.g. +256 700 000000"
            value={values.phone_number}
            onChange={(e) => set("phone_number", e.target.value)}
            required
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="email">Email address</Label>
          <Input
            id="email"
            type="email"
            placeholder="e.g. sarah.akello@example.com"
            value={values.email}
            onChange={(e) => set("email", e.target.value)}
            required
          />
        </div>

        {isEdit && (
          <>
            <div className="space-y-2">
              <Label htmlFor="payment_date">Payment date</Label>
              <Input
                id="payment_date"
                type="date"
                value={values.payment_date ?? ""}
                onChange={(e) => set("payment_date", e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="status">Membership status</Label>
              <Select
                value={values.status ?? "active"}
                onValueChange={(v) => set("status", v as "active" | "inactive")}
              >
                <SelectTrigger id="status">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-3 py-2.5 sm:col-span-2">
              <div>
                <Label htmlFor="fee_exempt">Fee exempt</Label>
                <p className="text-xs text-muted-foreground">
                  Executives, patrons and honorary members are not charged the
                  membership fee.
                </p>
              </div>
              <Switch
                id="fee_exempt"
                checked={values.fee_exempt ?? false}
                onCheckedChange={(v) => set("fee_exempt", v)}
              />
            </div>

            {values.fee_exempt && (
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="fee_exempt_reason">Exemption reason</Label>
                <Input
                  id="fee_exempt_reason"
                  placeholder="e.g. Executive member, Patron, Honorary"
                  value={values.fee_exempt_reason ?? ""}
                  onChange={(e) => set("fee_exempt_reason", e.target.value)}
                />
              </div>
            )}
          </>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      {isEdit ? (
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onSuccess}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Saving…
              </>
            ) : (
              <>
                <Save className="size-4" /> Save changes
              </>
            )}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="submit"
            variant="outline"
            className="flex-1"
            disabled={loading}
            onClick={() => setSubmitMode("save")}
          >
            {loading && submitMode === "save" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Save member
          </Button>
          <Button
            type="submit"
            className="flex-1"
            disabled={loading}
            onClick={() => setSubmitMode("save_and_email")}
          >
            {loading && submitMode === "save_and_email" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : submitMode === "save_and_email" ? (
              <Send className="size-4" />
            ) : (
              <Mail className="size-4" />
            )}
            Save &amp; email card
          </Button>
        </div>
      )}

      {!isEdit && (
        <p className="text-center text-xs text-muted-foreground sm:text-left">
          Payment date, membership year and status are set automatically.
        </p>
      )}
    </form>
  );
}

export function CancelLink({ href = "/members" }: { href?: string }) {
  return (
    <Button asChild variant="ghost">
      <Link href={href}>Cancel</Link>
    </Button>
  );
}
