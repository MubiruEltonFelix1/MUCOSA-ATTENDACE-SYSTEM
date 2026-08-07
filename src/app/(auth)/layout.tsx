import { BrandMark } from "@/components/brand-mark";

export default function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-12">
      {/* Decorative background */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_50%_-10%,hsl(var(--primary)/0.08),transparent)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,hsl(var(--border)/0.4)_1px,transparent_1px),linear-gradient(to_bottom,hsl(var(--border)/0.4)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(60%_60%_at_50%_40%,black,transparent)]"
      />

      <div className="mb-8 flex flex-col items-center gap-3">
        <BrandMark className="size-12 rounded-2xl [&>svg]:size-6" />
        <p className="text-sm font-medium text-muted-foreground">
          Membership Management System
        </p>
      </div>

      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
