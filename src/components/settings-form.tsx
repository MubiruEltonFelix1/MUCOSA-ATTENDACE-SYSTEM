"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import type { AppSettings } from "@/lib/types";
import { updateSettings } from "@/app/(dashboard)/settings/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ImageUploadField } from "@/components/image-upload-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function SettingsForm({ settings }: { settings: AppSettings }) {
  const router = useRouter();

  const [associationName, setAssociationName] = useState(settings.association_name);
  const [membershipFee, setMembershipFee] = useState(String(settings.membership_fee || ""));
  const [emailSignature, setEmailSignature] = useState(settings.email_signature ?? "");
  const [cardTemplate, setCardTemplate] = useState<"modern" | "classic">(settings.card_template);
  const [accentColor, setAccentColor] = useState(settings.accent_color);
  const [logoUrl, setLogoUrl] = useState<string | null>(settings.logo_url);
  const [signatureUrl, setSignatureUrl] = useState<string | null>(settings.signature_url);
  const [signatoryName, setSignatoryName] = useState(settings.signatory_name ?? "");
  const [signatoryTitle, setSignatoryTitle] = useState(settings.signatory_title);
  const [currency, setCurrency] = useState(settings.currency);
  const [memberIdPrefix, setMemberIdPrefix] = useState(settings.membership_id_prefix);
  const [receiptPrefix, setReceiptPrefix] = useState(settings.receipt_prefix);

  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const result = await updateSettings({
        association_name: associationName,
        membership_fee: membershipFee === "" ? 0 : Number(membershipFee),
        email_signature: emailSignature.trim() || null,
        card_template: cardTemplate,
        accent_color: accentColor,
        logo_url: logoUrl,
        signature_url: signatureUrl,
        signatory_name: signatoryName.trim() || null,
        signatory_title: signatoryTitle.trim() || "President",
        currency: currency.trim().toUpperCase() || "UGX",
        membership_id_prefix: memberIdPrefix,
        receipt_prefix: receiptPrefix,
      });
      if (!result.ok) {
        toast.error(result.error ?? "Failed to save settings.");
        return;
      }
      toast.success("Settings saved");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Association</CardTitle>
          <CardDescription>
            These details appear on the membership card, receipts and in emails.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="association_name">Association name</Label>
            <Input
              id="association_name"
              value={associationName}
              onChange={(e) => setAssociationName(e.target.value)}
              required
            />
          </div>

          <ImageUploadField
            label="Association logo"
            value={logoUrl}
            onChange={setLogoUrl}
            prefix="logo"
            hint="PNG, JPG or SVG, up to 2 MB. A square image works best."
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Receipts & signature</CardTitle>
          <CardDescription>
            The authorised signature appears on every issued receipt.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <ImageUploadField
            label="President's signature"
            value={signatureUrl}
            onChange={setSignatureUrl}
            prefix="signature"
            hint="PNG with a transparent background works best. If left empty, the receipt shows a blank signature line."
          />

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="signatory_name">Signatory name</Label>
              <Input
                id="signatory_name"
                placeholder="e.g. Dr. Jane Smith"
                value={signatoryName}
                onChange={(e) => setSignatoryName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="signatory_title">Signatory title</Label>
              <Input
                id="signatory_title"
                placeholder="e.g. President"
                value={signatoryTitle}
                onChange={(e) => setSignatoryTitle(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Membership</CardTitle>
          <CardDescription>
            Membership fees are collected manually — this is for reference only.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="member_id_prefix">Membership ID prefix</Label>
              <Input
                id="member_id_prefix"
                placeholder="e.g. MUCOSA"
                value={memberIdPrefix}
                onChange={(e) => setMemberIdPrefix(e.target.value.toUpperCase())}
                className="font-mono text-sm uppercase"
                maxLength={10}
              />
              <p className="text-xs text-muted-foreground">
                Next member:{" "}
                <span className="font-mono">
                  {`${memberIdPrefix.trim() || "COMP"}-${new Date().getFullYear()}-0001`}
                </span>
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="receipt_prefix">Receipt prefix</Label>
              <Input
                id="receipt_prefix"
                placeholder="e.g. MUC"
                value={receiptPrefix}
                onChange={(e) => setReceiptPrefix(e.target.value.toUpperCase())}
                className="font-mono text-sm uppercase"
                maxLength={10}
              />
              <p className="text-xs text-muted-foreground">
                Next receipt:{" "}
                <span className="font-mono">
                  {`${receiptPrefix.trim() || "RCPT"}-${new Date().getFullYear()}-0001`}
                </span>
              </p>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="membership_fee">Membership fee (display only)</Label>
              <Input
                id="membership_fee"
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 10000"
                value={membershipFee}
                onChange={(e) => setMembershipFee(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="currency">Currency</Label>
              <Input
                id="currency"
                placeholder="e.g. UGX"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="font-mono text-sm uppercase"
                maxLength={10}
              />
              <p className="text-xs text-muted-foreground">
                Shown on receipts, e.g. UGX 10,000.00
              </p>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Card template</Label>
              <Select
                value={cardTemplate}
                onValueChange={(v) => setCardTemplate(v as "modern" | "classic")}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select template" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="modern">Modern (dark)</SelectItem>
                  <SelectItem value="classic">Classic (light)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="accent_color">Accent color</Label>
              <div className="flex items-center gap-3">
                <input
                  id="accent_color"
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-9 w-12 cursor-pointer rounded-md border border-border bg-transparent p-1"
                />
                <Input
                  value={accentColor}
                  onChange={(e) =>
                    /^#[0-9a-fA-F]{0,6}$/.test(e.target.value) && setAccentColor(e.target.value)
                  }
                  className="font-mono text-sm"
                  maxLength={7}
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="email_signature">Email signature</Label>
            <Textarea
              id="email_signature"
              rows={4}
              placeholder={"Best regards,\nThe Computing Association Team"}
              value={emailSignature}
              onChange={(e) => setEmailSignature(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Appended to the bottom of membership emails.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          {saving ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Saving…
            </>
          ) : (
            <>
              <Save className="size-4" /> Save settings
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
