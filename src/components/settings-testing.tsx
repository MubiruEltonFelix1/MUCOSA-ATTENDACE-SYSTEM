"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FlaskConical, Loader2, RotateCcw, UserPlus } from "lucide-react";
import { toast } from "sonner";
import {
  resetAllTestData,
  seedSampleMembers,
} from "@/app/(dashboard)/settings/actions";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function SettingsTesting() {
  const router = useRouter();
  const [seeding, setSeeding] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function handleSeed() {
    setSeeding(true);
    try {
      const result = await seedSampleMembers();
      if (result.ok) {
        toast.success(`Created ${result.created} sample member${result.created === 1 ? "" : "s"}`);
        if (result.emailErrors?.length) {
          toast.warning(`Cards were created but emails failed: ${result.emailErrors.join(" · ")}`);
        }
      } else {
        toast.error(result.error ?? "Failed to create sample members.");
      }
      router.refresh();
    } finally {
      setSeeding(false);
    }
  }

  async function handleReset() {
    setResetting(true);
    try {
      const result = await resetAllTestData();
      if (result.ok) {
        toast.success("Test data cleared — members and receipts restart at 0001");
      } else {
        toast.error(result.error ?? "Failed to reset test data.");
      }
      setConfirmOpen(false);
      setConfirmText("");
      router.refresh();
    } finally {
      setResetting(false);
    }
  }

  return (
    <Card className="border-dashed">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FlaskConical className="size-4 text-primary" />
          Testing
        </CardTitle>
        <CardDescription>
          For pre-launch testing only. Sample members use your admin email so
          test cards land in your inbox. Resetting removes every member and
          every receipt, and restarts both numbering sequences at 0001.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 sm:flex-row">
        <Button onClick={handleSeed} disabled={seeding} className="sm:flex-1">
          {seeding ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Creating sample members…
            </>
          ) : (
            <>
              <UserPlus className="size-4" /> Create 3 sample members & email cards
            </>
          )}
        </Button>

        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialogTrigger asChild>
            <Button variant="outline" className="text-destructive hover:text-destructive sm:flex-1">
              <RotateCcw className="size-4" /> Reset all test data
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Reset all test data?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently deletes <strong>every member and every
                receipt</strong> (with their email history), clears pending
                deletion requests, and restarts both numbering sequences at
                0001. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                Type <span className="font-mono font-semibold text-foreground">DELETE</span> to confirm:
              </p>
              <Input
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="DELETE"
                autoComplete="off"
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={resetting}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-white hover:bg-destructive/90"
                disabled={confirmText !== "DELETE" || resetting}
                onClick={handleReset}
              >
                {resetting ? "Resetting…" : "Reset everything"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}
