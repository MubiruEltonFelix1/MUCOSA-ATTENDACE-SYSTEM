"use client";

import { useState } from "react";
import { FileText, Image as ImageIcon, Mail, MoreHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { PaymentMethod, Receipt } from "@/lib/types";
import { formatDate, formatMoney } from "@/lib/utils";
import { deleteReceipt, resendReceiptEmail } from "@/app/(dashboard)/receipts/actions";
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
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  mobile_money: "Mobile Money",
  bank_transfer: "Bank Transfer",
  other: "Other",
};

function RowActions({ receipt }: { receipt: Receipt }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    setDeleting(true);
    try {
      const result = await deleteReceipt(receipt.id);
      if (!result.ok) {
        toast.error(result.error ?? "Failed to delete receipt.");
      } else if (result.requested) {
        toast.success("Deletion requested — pending super admin approval.");
      } else {
        toast.success("Receipt deleted");
      }
    } finally {
      setDeleting(false);
      setConfirmOpen(false);
    }
  }

  return (
    <div className="flex items-center justify-end">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="More actions">
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel>Receipt file</DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <a href={`/api/receipts/${receipt.id}/file?format=pdf`}>
              <FileText className="size-4" /> Download PDF
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={`/api/receipts/${receipt.id}/file?format=png`}>
              <ImageIcon className="size-4" /> Download PNG
            </a>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={!receipt.payer_email}
            onClick={async () => {
              const result = await resendReceiptEmail(receipt.id);
              if (result.ok) {
                toast.success(`Receipt emailed to ${receipt.payer_email}`);
              } else {
                toast.error(result.error ?? "Failed to send the receipt email.");
              }
            }}
          >
            <Mail className="size-4" /> Resend email
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onSelect={() => setConfirmOpen(true)}
          >
            <Trash2 className="size-4" /> Delete receipt
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete receipt {receipt.receipt_number}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the receipt. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function ReceiptsTable({ receipts, currency }: { receipts: Receipt[]; currency: string }) {
  if (receipts.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-16 text-center">
        <FileText className="size-8 text-muted-foreground/50" />
        <p className="text-sm font-medium">No receipts found</p>
        <p className="text-sm text-muted-foreground">
          Issue an e-receipt for any payment — membership fees, products, donations.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Receipt No.</TableHead>
            <TableHead>Payer</TableHead>
            <TableHead>Description</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>Method</TableHead>
            <TableHead>Date</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {receipts.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="font-mono text-xs">{r.receipt_number}</TableCell>
              <TableCell>
                <div className="font-medium">{r.payer_name}</div>
                {r.payer_email && (
                  <div className="text-xs text-muted-foreground">{r.payer_email}</div>
                )}
              </TableCell>
              <TableCell className="text-muted-foreground">{r.description}</TableCell>
              <TableCell className="text-right font-semibold tabular-nums">
                {formatMoney(Number(r.amount), currency)}
              </TableCell>
              <TableCell className="whitespace-nowrap text-muted-foreground">
                {METHOD_LABELS[r.payment_method]}
              </TableCell>
              <TableCell className="whitespace-nowrap">{formatDate(r.payment_date)}</TableCell>
              <TableCell>
                <RowActions receipt={r} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
