"use client";

import { useState } from "react";
import Link from "next/link";
import { FileDown, FileText, Image, Mail, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import type { Member } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { deleteMember, resendMemberEmail } from "@/app/(dashboard)/members/actions";
import { MemberStatusBadge } from "@/components/member-status-badge";
import { Badge } from "@/components/ui/badge";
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
import { toast } from "sonner";

interface MembersTableProps {
  members: Member[];
}

function RowActions({ member }: { member: Member }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    setDeleting(true);
    try {
      const result = await deleteMember(member.id);
      if (!result.ok) {
        toast.error(result.error ?? "Failed to delete member.");
      } else if (result.requested) {
        toast.success("Deletion requested — pending super admin approval.");
      } else {
        toast.success("Member deleted");
      }
    } finally {
      setDeleting(false);
      setConfirmOpen(false);
    }
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <Button asChild variant="ghost" size="sm">
        <Link href={`/members/${member.id}`}>View</Link>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="More actions">
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel>Membership card</DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <a href={`/api/members/${member.id}/card?format=png`}>
              <Image className="size-4" /> Download PNG
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={`/api/members/${member.id}/card?format=pdf`}>
              <FileText className="size-4" /> Download PDF
            </a>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href={`/members/${member.id}`}>
              <Pencil className="size-4" /> Edit details
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={async () => {
              const result = await resendMemberEmail(member.id);
              if (result.ok) {
                toast.success(`Card emailed to ${member.email}`);
              } else {
                toast.error(result.error ?? "Failed to send email.");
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
            <Trash2 className="size-4" /> Delete member
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {member.full_name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the member and their email history.
              This action cannot be undone.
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

export function MembersTable({ members }: MembersTableProps) {
  if (members.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-16 text-center">
        <FileDown className="size-8 text-muted-foreground/50" />
        <p className="text-sm font-medium">No members found</p>
        <p className="text-sm text-muted-foreground">
          Try a different search, or register a new member.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Reg. Number</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Phone</TableHead>
            <TableHead>Membership ID</TableHead>
            <TableHead>Payment Date</TableHead>
            <TableHead>Date Added</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.map((m) => (
            <TableRow key={m.id}>
              <TableCell>
                <div className="flex items-center gap-2">
                  <span className="font-medium">{m.full_name}</span>
                  <MemberStatusBadge status={m.status} />
                  {m.fee_exempt && (
                    <Badge
                      variant="outline"
                      className="shrink-0 bg-sky-500/10 text-sky-700 dark:text-sky-400"
                    >
                      {m.fee_exempt_reason || "Fee exempt"}
                    </Badge>
                  )}
                </div>
              </TableCell>
              <TableCell className="text-muted-foreground">{m.registration_number}</TableCell>
              <TableCell className="text-muted-foreground">{m.email}</TableCell>
              <TableCell className="whitespace-nowrap text-muted-foreground">{m.phone_number}</TableCell>
              <TableCell className="font-mono text-xs">{m.membership_id}</TableCell>
              <TableCell className="whitespace-nowrap">{formatDate(m.payment_date)}</TableCell>
              <TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(m.created_at)}</TableCell>
              <TableCell>
                <RowActions member={m} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
