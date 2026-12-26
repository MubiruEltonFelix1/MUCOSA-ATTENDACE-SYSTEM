"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Receipt,
  Ticket,
  RefreshCcw,
  ScanLine,
  ScrollText,
  Settings,
  ShieldCheck,
  Sun,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { useTheme } from "next-themes";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { BrandMark } from "@/components/brand-mark";

const BASE_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/scan", label: "Scan card", icon: ScanLine },
  { href: "/members", label: "Members", icon: Users },
  { href: "/receipts", label: "Receipts", icon: Receipt },
  { href: "/dinner-tickets", label: "Dinner Tickets", icon: Ticket },
  { href: "/renewals", label: "Renewals", icon: RefreshCcw },
  { href: "/collections", label: "Collections", icon: Wallet },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

const SUPER_NAV = [
  { href: "/admins", label: "Administrators", icon: ShieldCheck },
  { href: "/audit", label: "Audit log", icon: ScrollText },
];

interface AppSidebarProps {
  associationName: string;
  logoUrl: string | null;
  adminName: string;
  adminEmail: string;
  adminRole: "super_admin" | "admin";
}

function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button
      variant="ghost"
      size="icon"
      className={cn("text-muted-foreground", className)}
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      aria-label="Toggle dark mode"
    >
      {resolvedTheme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}

function Brand({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  return (
    <div className="flex items-center gap-3">
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt={`${name} logo`}
          className="size-9 rounded-xl border border-border object-contain bg-white p-1"
        />
      ) : (
        <BrandMark className="size-9 rounded-xl [&>svg]:size-[18px]" />
      )}
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold leading-tight">{name}</p>
        <p className="truncate text-[11px] text-muted-foreground">Membership Portal</p>
      </div>
    </div>
  );
}

function NavLinks({
  items,
}: {
  items: { href: string; label: string; icon: React.ComponentType<{ className?: string }> }[];
}) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1">
      {items.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Icon className="size-4 shrink-0" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function SignOutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function signOut() {
    setLoading(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button
      variant="ghost"
      className="w-full justify-start gap-3 text-muted-foreground hover:text-destructive"
      onClick={signOut}
      disabled={loading}
    >
      <LogOut className="size-4 shrink-0" />
      {loading ? "Signing out…" : "Sign out"}
    </Button>
  );
}

function AdminCard({ name, email }: { name: string; email: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5">
      <Avatar className="size-8">
        <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
          {initials || "A"}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium leading-tight">{name}</p>
        <p className="truncate text-[11px] text-muted-foreground">{email}</p>
      </div>
      <ThemeToggle />
    </div>
  );
}

export function AppSidebar({
  associationName,
  logoUrl,
  adminName,
  adminEmail,
  adminRole,
}: AppSidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = adminRole === "super_admin" ? [...BASE_NAV, ...SUPER_NAV] : BASE_NAV;

  const sidebarInner = (
    <div className="flex h-full flex-col gap-6">
      <div className="px-2 pt-2">
        <Brand name={associationName} logoUrl={logoUrl} />
      </div>

      <div className="px-2">
        <Button asChild className="w-full justify-start gap-2">
          <Link href="/members/new" onClick={() => setMobileOpen(false)}>
            <UserPlus className="size-4" />
            Register member
          </Link>
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2">
        <NavLinks items={navItems} />
      </div>

      <div className="px-2 pb-2">
        <AdminCard name={adminName} email={adminEmail} />
        <div className="mt-1.5 px-1">
          <SignOutButton />
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-border bg-background/80 px-4 py-3 backdrop-blur lg:hidden">
        <div className="min-w-0">
          <Brand name={associationName} logoUrl={logoUrl} />
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open menu">
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-4">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              {sidebarInner}
            </SheetContent>
          </Sheet>
        </div>
      </header>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-border bg-background/60 p-3 backdrop-blur lg:block">
        {sidebarInner}
      </aside>
    </>
  );
}

