"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Image as ImageIcon, Mail, Pencil, RefreshCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Member } from "@/lib/types";
import { deleteMember, resendMemberEmail } from "@/app/(dashboard)/members/actions";
import { renewMember } from "@/app/(dashboard)/renewals/actions";
import { MemberForm } from "@/components/member-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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

interface MemberDetailActionsProps {
  member: Member;
}

export function MemberDetailActions({ member }: MemberDetailActionsProps) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [renewing, setRenewing] = useState(false);

  const nextYear = new Date().getFullYear() + 1;
  const dueForRenewal = member.membership_year < nextYear;

  async function renew() {
    setRenewing(true);
    try {
      const result = await renewMember(member.id, nextYear);
      if (!result.ok) {
        toast.error(result.error ?? "Failed to renew member.");
      } else {
        toast.success(`${member.full_name} renewed for ${nextYear}`);
        router.refresh();
      }
    } finally {
      setRenewing(false);
    }
  }

  async function resend() {
    setBusy(true);
    try {
      const result = await resendMemberEmail(member.id);
      if (result.ok) {
        toast.success(`Card emailed to ${member.email}`);
      } else {
        toast.error(result.error ?? "Failed to send email.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function del() {
    const result = await deleteMember(member.id);
    if (!result.ok) {
      toast.error(result.error ?? "Failed to delete member.");
    } else if (result.requested) {
      toast.success("Deletion requested — pending super admin approval.");
    } else {
      toast.success("Member deleted");
      router.push("/members");
      router.refresh();
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button asChild variant="outline">
        <a href={`/api/members/${member.id}/card?format=png`}>
          <ImageIcon className="size-4" /> PNG
        </a>
      </Button>
      <Button asChild variant="outline">
        <a href={`/api/members/${member.id}/card?format=pdf`}>
          <FileText className="size-4" /> PDF
        </a>
      </Button>
      <Button variant="outline" onClick={resend} disabled={busy}>
        <Mail className="size-4" /> Resend email
      </Button>
      {dueForRenewal && (
        <Button variant="outline" onClick={renew} disabled={renewing || busy}>
          <RefreshCcw className="size-4" />
          {renewing ? "Renewing…" : `Renew for ${nextYear}`}
        </Button>
      )}
      <Button variant="outline" onClick={() => setEditOpen(true)}>
        <Pencil className="size-4" /> Edit
      </Button>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="ghost" className="text-destructive hover:text-destructive">
            <Trash2 className="size-4" /> Delete
          </Button>
        </AlertDialogTrigger>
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
              onClick={del}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit {member.full_name}</DialogTitle>
            <DialogDescription>
              Update the member&apos;s details. The membership ID cannot be changed.
            </DialogDescription>
          </DialogHeader>
          <MemberForm
            mode="edit"
            memberId={member.id}
            initialValues={{
              full_name: member.full_name,
              registration_number: member.registration_number,
              email: member.email,
              phone_number: member.phone_number,
              payment_date: member.payment_date,
              status: member.status,
              fee_exempt: member.fee_exempt,
              fee_exempt_reason: member.fee_exempt_reason,
            }}
            onSuccess={() => setEditOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
