import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

function toDate(date: string | Date): Date {
  if (date instanceof Date) return date;
  // "YYYY-MM-DD" (date column) → parse as local midnight;
  // anything else (ISO timestamp) → parse directly.
  const d = /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Date(`${date}T00:00:00`)
    : new Date(date);
  return Number.isNaN(d.getTime()) ? new Date(NaN) : d;
}

export function formatDate(date: string | Date | null | undefined): string {
  if (!date) return "—";
  const d = toDate(date);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatDateTime(date: string | Date | null | undefined): string {
  if (!date) return "—";
  const d = toDate(date);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

/** Formats a money amount with a currency code, e.g. "UGX 10,000.00". */
export function formatMoney(amount: number, currency?: string | null): string {
  const n = new Intl.NumberFormat("en", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  const code = (currency ?? "").trim().toUpperCase();
  return code ? `${code} ${n}` : n;
}
