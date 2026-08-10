"use client";

import { useState } from "react";
import { BadgeCheck, Camera, Keyboard, Loader2, RefreshCcw, ShieldAlert } from "lucide-react";
import { Scanner } from "@yudiel/react-qr-scanner";
import { toast } from "sonner";
import { verifyScannedCard, type ScannedCardResult } from "@/app/(dashboard)/scan/actions";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function QrScannerPage() {
  const [result, setResult] = useState<ScannedCardResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manual, setManual] = useState("");

  async function handleCode(raw: string) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await verifyScannedCard(raw);
      if (!res.ok) {
        toast.error(res.error ?? "Verification failed.");
        return;
      }
      setResult(res);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setResult(null);
    setManual("");
  }

  if (result) {
    const valid = result.valid === true;
    const active = valid && result.status === "active";
    return (
      <div className="mx-auto max-w-md space-y-4">
        {valid ? (
          <Card className={active ? "border-emerald-500/40" : ""}>
            <CardContent className="px-6 py-8">
              <div className="flex flex-col items-center gap-3 text-center">
                <div className="flex size-16 items-center justify-center rounded-full bg-emerald-500/10">
                  <BadgeCheck className="size-9 text-emerald-500" />
                </div>
                <div>
                  <h1 className="text-2xl font-semibold">
                    {active ? "Valid Member" : "Membership Inactive"}
                  </h1>
                  <p className="mt-1 text-sm text-muted-foreground">{result.full_name}</p>
                </div>
              </div>

              <div className="mt-6 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
                <p className="text-sm font-medium text-amber-700 dark:text-amber-400">
                  Check before accepting
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  The 6-character code must match the code printed on the card.
                </p>
              </div>

              <div className="mt-4 divide-y divide-border rounded-xl border border-border">
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <span className="text-sm text-muted-foreground">Verify Code</span>
                  <span className="rounded-lg bg-primary/10 px-3 py-1 font-mono text-xl font-bold tracking-[0.3em] text-primary">
                    {result.verify_code ?? "------"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <span className="text-sm text-muted-foreground">Membership ID</span>
                  <span className="font-mono text-sm font-semibold">{result.membership_id}</span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <span className="text-sm text-muted-foreground">Registration No.</span>
                  <span className="text-sm font-medium">{result.registration_number}</span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <span className="text-sm text-muted-foreground">Payment Date</span>
                  <span className="text-sm font-medium">{formatDate(result.payment_date)}</span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <span className="text-sm text-muted-foreground">Status</span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      active
                        ? "bg-emerald-500/15 text-emerald-600"
                        : "bg-amber-500/15 text-amber-600"
                    }`}
                  >
                    {active ? "Active" : "Inactive"}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 px-6 py-10 text-center">
              <div className="flex size-16 items-center justify-center rounded-full bg-red-500/10">
                <ShieldAlert className="size-9 text-red-500" />
              </div>
              <h1 className="text-2xl font-semibold">Invalid Membership</h1>
              <p className="text-sm text-muted-foreground">
                No record matches the scanned code. Do not accept this card.
              </p>
              {result.membership_id && (
                <p className="rounded-lg bg-muted px-3 py-1.5 font-mono text-xs text-muted-foreground">
                  {result.membership_id}
                </p>
              )}
            </CardContent>
          </Card>
        )}

        <Button className="w-full" onClick={reset}>
          <RefreshCcw className="size-4" /> Scan next card
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Camera className="size-4 text-primary" />
            Point your camera at the card&apos;s QR code
          </div>

          {cameraError ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {cameraError}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-black">
              <Scanner
                onScan={(detectedCodes) => {
                  const raw = detectedCodes[0]?.rawValue;
                  if (raw) handleCode(raw);
                }}
                onError={(err) => {
                  console.error("QR scanner error:", err);
                  setCameraError(
                    "Could not access the camera. Allow camera permission, or enter the membership ID manually below."
                  );
                }}
                constraints={{ facingMode: "environment" }}
                formats={["qr_code"]}
                scanDelay={500}
                sound
                styles={{ container: { width: "100%", minHeight: 280 } }}
              />
            </div>
          )}

          {busy && (
            <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Checking card…
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Keyboard className="size-4 text-primary" />
            Or type the membership ID manually
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="COMP-2025-0001"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              className="font-mono"
              onKeyDown={(e) => {
                if (e.key === "Enter" && manual.trim()) handleCode(manual);
              }}
            />
            <Button
              onClick={() => manual.trim() && handleCode(manual)}
              disabled={!manual.trim() || busy}
            >
              Check
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
