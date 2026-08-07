"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function MemberSearch() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const current = searchParams.get("q") ?? "";

  function navigate(value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value.trim()) {
      params.set("q", value.trim());
    } else {
      params.delete("q");
    }
    params.delete("page");
    router.push(`/members?${params.toString()}`);
  }

  return (
    <form
      className="relative w-full sm:max-w-sm"
      onSubmit={(e) => {
        e.preventDefault();
        const input = e.currentTarget.elements.namedItem("q") as HTMLInputElement;
        navigate(input.value);
      }}
    >
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        name="q"
        defaultValue={current}
        placeholder="Search name, reg no, ID, email, phone…"
        className="pl-9 pr-9"
        onChange={(e) => {
          if (!e.target.value) navigate("");
        }}
      />
      {current && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute right-1 top-1/2 size-7 -translate-y-1/2 text-muted-foreground"
          onClick={() => navigate("")}
          aria-label="Clear search"
        >
          <X className="size-4" />
        </Button>
      )}
    </form>
  );
}
