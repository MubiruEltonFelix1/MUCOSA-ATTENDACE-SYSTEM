/**
 * Shared logo fetching for card/receipt rendering. The logo is fetched at
 * most once per 5 minutes per URL — repeated renders never re-download it.
 */

const LOGO_TTL_MS = 5 * 60 * 1000;
const LOGO_FETCH_TIMEOUT_MS = 2500;
const logoCache = new Map<string, { data: string; expires: number }>();

export async function logoDataUri(url: string | null): Promise<string | null> {
  if (!url) return null;

  const cached = logoCache.get(url);
  if (cached && cached.expires > Date.now()) return cached.data;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(LOGO_FETCH_TIMEOUT_MS) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const mime = (res.headers.get("content-type") ?? "image/png").split(";")[0];
    const data = `data:${mime};base64,${buf.toString("base64")}`;
    logoCache.set(url, { data, expires: Date.now() + LOGO_TTL_MS });
    return data;
  } catch {
    return null;
  }
}
