/**
 * Shared member-search + CSV helpers, used by both the members list page
 * and the CSV export so they search identically.
 */

/**
 * Builds the PostgREST `.or()` filter for the member search box.
 * Returns null when the query is empty/unsafe.
 */
export function memberSearchFilter(query: string): string | null {
  // Escape characters that would break the .or() filter syntax.
  const safe = query.replace(/%/g, "").replace(/,/g, " ").trim();
  if (!safe) return null;
  return `full_name.ilike.%${safe}%,registration_number.ilike.%${safe}%,membership_id.ilike.%${safe}%,email.ilike.%${safe}%,phone_number.ilike.%${safe}%`;
}

/** RFC 4180 CSV cell escaping. */
export function csvCell(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Serializes rows to CSV (CRLF, header row). */
export function toCsv<T extends object>(
  rows: T[],
  columns: { header: string; key: keyof T & string }[]
): string {
  const header = columns.map((c) => csvCell(c.header)).join(",");
  const body = rows.map((row) =>
    columns
      .map((c) => csvCell(row[c.key] as string | number | null | undefined))
      .join(",")
  );
  return [header, ...body].join("\r\n");
}
