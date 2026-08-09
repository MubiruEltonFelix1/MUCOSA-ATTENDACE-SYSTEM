"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck, ShieldPlus, Trash2, UserPlus, UserX } from "lucide-react";
import { toast } from "sonner";
import type { Admin, AdminRole, DeleteRequest } from "@/lib/types";
import {
  createAdmin,
  removeAdmin,
  resolveDeleteRequest,
  toggleAdminActive,
  updateAdminRole,
} from "@/app/(dashboard)/admin/actions";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

interface AdminManagementProps {
  admins: Admin[];
  requests: DeleteRequest[];
  currentAdminId: string;
}

export function AdminManagement({ admins, requests, currentAdminId }: AdminManagementProps) {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const result = await createAdmin({ name, email, password });
      if (!result.ok) {
        toast.error(result.error ?? "Failed to create administrator.");
        return;
      }
      toast.success(`Administrator created — ${email}`);
      setName("");
      setEmail("");
      setPassword("");
      router.refresh();
    } finally {
      setCreating(false);
    }
  }

  async function run(
    id: string,
    fn: () => Promise<{ ok: boolean; error?: string }>,
    successMessage: string
  ) {
    setBusyId(id);
    try {
      const result = await fn();
      if (!result.ok) {
        toast.error(result.error ?? "Action failed.");
        return;
      }
      toast.success(successMessage);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  const pending = requests.filter((r) => r.status === "pending");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Create admin */}
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-border bg-card p-5"
        noValidate
      >
        <div className="mb-4 flex items-center gap-2">
          <UserPlus className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">Add an administrator</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="admin_name">Full name</Label>
            <Input
              id="admin_name"
              placeholder="e.g. Finance Secretary"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="admin_email">Email</Label>
            <Input
              id="admin_email"
              type="email"
              placeholder="secretary@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="admin_password">Temporary password</Label>
            <Input
              id="admin_password"
              type="password"
              placeholder="min. 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
            />
          </div>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          New administrators can register members, issue receipts and send
          emails — but cannot delete anything. Deletions become requests for
          you to approve.
        </p>
        <Button type="submit" className="mt-4" disabled={creating}>
          {creating ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Creating…
            </>
          ) : (
            <>
              <ShieldPlus className="size-4" /> Create administrator
            </>
          )}
        </Button>
      </form>

      {/* Pending deletion requests */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="mb-3 flex items-center gap-2">
          <ShieldCheck className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">
            Deletion requests{" "}
            {pending.length > 0 && (
              <Badge variant="destructive" className="ml-1">
                {pending.length} pending
              </Badge>
            )}
          </h2>
        </div>
        {pending.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No pending deletion requests.
          </p>
        ) : (
          <div className="space-y-2">
            {pending.map((r) => (
              <div
                key={r.id}
                className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    <Badge variant="outline" className="mr-2 font-mono text-[10px] uppercase">
                      {r.request_type}
                    </Badge>
                    {r.target_label}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Requested {formatDate(r.created_at)} · {r.status}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === r.id}
                    onClick={() =>
                      run(
                        r.id,
                        () => resolveDeleteRequest(r.id, true),
                        "Request approved — deleted"
                      )
                    }
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busyId === r.id}
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() =>
                      run(r.id, () => resolveDeleteRequest(r.id, false), "Request rejected")
                    }
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Admins list */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Administrator</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Added</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {admins.map((a) => {
              const isSelf = a.id === currentAdminId;
              return (
                <TableRow key={a.id}>
                  <TableCell>
                    <div className="font-medium">
                      {a.name}
                      {isSelf && (
                        <Badge variant="secondary" className="ml-2">
                          You
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">{a.email}</div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={a.role === "super_admin" ? "default" : "outline"}
                      className={
                        a.role === "super_admin"
                          ? "bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-400"
                          : "text-muted-foreground"
                      }
                    >
                      {a.role === "super_admin" ? "Super admin" : "Admin"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={
                        a.is_active
                          ? "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-400"
                          : "text-muted-foreground"
                      }
                    >
                      {a.is_active ? "Active" : "Deactivated"}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatDate(a.created_at)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      {!isSelf && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busyId === a.id}
                            onClick={() =>
                              run(
                                a.id,
                                () =>
                                  updateAdminRole(
                                    a.id,
                                    a.role === "super_admin" ? "admin" : "super_admin"
                                  ),
                                a.role === "super_admin"
                                  ? "Demoted to admin"
                                  : "Promoted to super admin"
                              )
                            }
                          >
                            {a.role === "super_admin" ? "Demote" : "Promote"}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busyId === a.id}
                            className="text-muted-foreground"
                            onClick={() =>
                              run(
                                a.id,
                                () => toggleAdminActive(a.id, !a.is_active),
                                a.is_active ? "Deactivated" : "Activated"
                              )
                            }
                          >
                            {a.is_active ? (
                              <UserX className="size-4" />
                            ) : (
                              <UserPlus className="size-4" />
                            )}
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-destructive hover:text-destructive"
                                disabled={busyId === a.id}
                                aria-label={`Remove ${a.name}`}
                              >
                                <Trash2 className="size-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Remove {a.name}?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  This permanently deletes their account and they
                                  will no longer be able to sign in.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  className="bg-destructive text-white hover:bg-destructive/90"
                                  onClick={() =>
                                    run(a.id, () => removeAdmin(a.id), "Administrator removed")
                                  }
                                >
                                  Remove
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
