"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, RefreshCcw } from "lucide-react";
import { toast } from "sonner";
import type { Member } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { renewAllMembers, renewMember } from "@/app/(dashboard)/renewals/actions";
import { Button } from "@/components/ui/button";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface RenewalsTableProps {
  members: Member[];
  nextYear: number;
  dueCount: number;
}

export function RenewalsTable({ members, nextYear, dueCount }: RenewalsTableProps) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [renewingAll, setRenewingAll] = useState(false);

  async function renewOne(id: string, name: string) {
    setBusyId(id);
    try {
      const result = await renewMember(id, nextYear);
      if (!result.ok) {
        toast.error(result.error ?? "Failed to renew member.");
        return;
      }
      toast.success(`${name} renewed for ${nextYear}`);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function renewAll() {
    setRenewingAll(true);
    try {
      const result = await renewAllMembers(nextYear);
      if (!result.ok) {
        toast.error(result.error ?? "Failed to renew members.");
        return;
      }
      toast.success(`All ${dueCount} members renewed for ${nextYear}`);
      router.refresh();
    } finally {
      setRenewingAll(false);
    }
  }

  if (members.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-16 text-center">
        <CheckCircle2 className="size-8 text-emerald-500" />
        <p className="text-sm font-medium">All caught up</p>
        <p className="text-sm text-muted-foreground">
          Every member is renewed for {nextYear}.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button disabled={renewingAll || dueCount === 0}>
              {renewingAll ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCcw className="size-4" />
              )}
              Renew all ({dueCount})
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Renew {dueCount} members for {nextYear}?</AlertDialogTitle>
              <AlertDialogDescription>
                This sets their membership year to {nextYear}, payment date to
                today, and status to active. Membership IDs are unchanged.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={renewAll}>Renew all</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Membership ID</TableHead>
              <TableHead>Reg. Number</TableHead>
              <TableHead>Paid Through</TableHead>
              <TableHead>Last Payment</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.map((m) => (
              <TableRow key={m.id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{m.full_name}</span>
                    {m.fee_exempt && (
                      <span className="shrink-0 rounded-md bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-sky-700 dark:text-sky-400">
                        {m.fee_exempt_reason || "Exempt"}
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="font-mono text-xs">{m.membership_id}</TableCell>
                <TableCell className="text-muted-foreground">{m.registration_number}</TableCell>
                <TableCell>
                  <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                    {m.membership_year}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {formatDate(m.payment_date)}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === m.id}
                    onClick={() => renewOne(m.id, m.full_name)}
                  >
                    {busyId === m.id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <RefreshCcw className="size-3.5" />
                    )}
                    Renew for {nextYear}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
