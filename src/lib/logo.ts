/**
 * Shared image fetching for card/receipt rendering (logo, signature…).
 * Each URL is fetched at most once per 5 minutes — repeated renders
 * never re-download it.
 */

const IMAGE_TTL_MS = 5 * 60 * 1000;
const IMAGE_FETCH_TIMEOUT_MS = 2500;
const imageCache = new Map<string, { data: string; expires: number }>();

export async function imageDataUri(url: string | null): Promise<string | null> {
  if (!url) return null;

  const cached = imageCache.get(url);
  if (cached && cached.expires > Date.now()) return cached.data;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const mime = (res.headers.get("content-type") ?? "image/png").split(";")[0];
    const data = `data:${mime};base64,${buf.toString("base64")}`;
    imageCache.set(url, { data, expires: Date.now() + IMAGE_TTL_MS });
    return data;
  } catch {
    return null;
  }
}
