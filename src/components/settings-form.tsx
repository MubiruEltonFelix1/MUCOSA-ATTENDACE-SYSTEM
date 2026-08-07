"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import type { AppSettings } from "@/lib/types";
import { updateSettings } from "@/app/(dashboard)/settings/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

export function SettingsForm({ settings }: { settings: AppSettings }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [associationName, setAssociationName] = useState(settings.association_name);
  const [membershipFee, setMembershipFee] = useState(String(settings.membership_fee || ""));
  const [emailSignature, setEmailSignature] = useState(settings.email_signature ?? "");
  const [cardTemplate, setCardTemplate] = useState<"modern" | "classic">(settings.card_template);
  const [accentColor, setAccentColor] = useState(settings.accent_color);
  const [logoUrl, setLogoUrl] = useState<string | null>(settings.logo_url);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file (PNG, JPG or SVG).");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      toast.error("Logo must be smaller than 2 MB.");
      return;
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "png";
      const path = `logo-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("logos").upload(path, file, {
        cacheControl: "3600",
        upsert: false,
      });
      if (error) throw new Error(error.message);

      const { data } = supabase.storage.from("logos").getPublicUrl(path);
      setLogoUrl(data.publicUrl);
      toast.success("Logo uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload the logo.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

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
            These details appear on the membership card and in emails.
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

          <div className="space-y-2">
            <Label>Association logo</Label>
            <div className="flex items-center gap-4">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt="Association logo"
                  className="size-16 rounded-xl border border-border bg-white object-contain p-1.5"
                />
              ) : (
                <div className="flex size-16 items-center justify-center rounded-xl border border-dashed text-muted-foreground">
                  <ImagePlus className="size-5" />
                </div>
              )}
              <div className="flex flex-col gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleLogoChange}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploading ? (
                    <>
                      <Loader2 className="size-4 animate-spin" /> Uploading…
                    </>
                  ) : (
                    <>
                      <ImagePlus className="size-4" /> {logoUrl ? "Replace logo" : "Upload logo"}
                    </>
                  )}
                </Button>
                {logoUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => setLogoUrl(null)}
                  >
                    <Trash2 className="size-4" /> Remove logo
                  </Button>
                )}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              PNG, JPG or SVG, up to 2 MB. A square image works best.
            </p>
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
        <Button type="submit" disabled={saving || uploading}>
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
