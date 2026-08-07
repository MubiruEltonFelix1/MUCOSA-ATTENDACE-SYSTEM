import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import type { MemberStatus } from "@/lib/types";

export function MemberStatusBadge({ status }: { status: MemberStatus }) {
  return (
    <Badge
      variant={status === "active" ? "default" : "secondary"}
      className={cn(
        status === "active"
          ? "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-400"
          : "text-muted-foreground"
      )}
    >
      <span
        className={cn(
          "mr-1.5 size-1.5 rounded-full",
          status === "active" ? "bg-emerald-500" : "bg-muted-foreground"
        )}
      />
      {status === "active" ? "Active" : "Inactive"}
    </Badge>
  );
}
