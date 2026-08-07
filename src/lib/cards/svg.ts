import { readFileSync } from "node:fs";
import path from "node:path";
import { generateQrDataUri } from "@/lib/qr";

export const CARD_W = 1050;
export const CARD_H = 660;
/** Render scale for crisp downloads (SVG width/height = CARD_W * SCALE). */
export const CARD_SCALE = 2;

const FONT_DIR = path.join(process.cwd(), "src", "lib", "cards", "fonts");

export interface CardData {
  associationName: string;
  logoUrl: string | null;
  memberName: string;
  registrationNumber: string;
  membershipId: string;
  phoneNumber: string;
  membershipYear: number;
  paymentDate: string; // YYYY-MM-DD
  status: "active" | "inactive";
  qrContent: string;
  template: "modern" | "classic";
  accentColor: string;
}

function fontFace(family: string, weight: number, file: string): string {
  const data = readFileSync(path.join(FONT_DIR, file)).toString("base64");
  return `@font-face{font-family:'${family}';font-weight:${weight};font-style:normal;src:url(data:font/ttf;base64,${data}) format('truetype');}`;
}

function fontStyles(): string {
  return [
    fontFace("InterCard", 400, "Inter-Regular.ttf"),
    fontFace("InterCard", 600, "Inter-SemiBold.ttf"),
    fontFace("InterCard", 800, "Inter-ExtraBold.ttf"),
  ].join("");
}

/** Escape text for safe embedding inside SVG. */
export function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

/** In-process logo cache so repeated card renders never re-fetch the logo. */
const LOGO_TTL_MS = 5 * 60 * 1000;
const LOGO_FETCH_TIMEOUT_MS = 2500;
const logoCache = new Map<string, { data: string; expires: number }>();

async function logoDataUri(url: string | null): Promise<string | null> {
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

function logoBlock(
  logoUri: string | null,
  associationName: string,
  accent: string
): string {
  if (logoUri) {
    return `
      <g>
        <rect x="64" y="64" width="92" height="92" rx="18" fill="#ffffff"/>
        <image x="80" y="80" width="60" height="60" href="${logoUri}" preserveAspectRatio="xMidYMid meet"/>
      </g>`;
  }
  const letter = esc((associationName.trim()[0] ?? "A").toUpperCase());
  return `
    <g>
      <rect x="64" y="64" width="92" height="92" rx="18" fill="#ffffff"/>
      <text x="110" y="120" text-anchor="middle" font-family="InterCard" font-weight="800" font-size="44" fill="${accent}">${letter}</text>
    </g>`;
}

function label(x: number, y: number, text: string, accent: string): string {
  return `<text x="${x}" y="${y}" font-family="InterCard" font-weight="600" font-size="13" letter-spacing="3" fill="${accent}">${esc(text.toUpperCase())}</text>`;
}

function detailLabel(x: number, y: number, text: string): string {
  return `<text x="${x}" y="${y}" font-family="InterCard" font-weight="600" font-size="11.5" letter-spacing="2.2" fill="rgba(255,255,255,0.55)">${esc(text.toUpperCase())}</text>`;
}

function modernTemplate(
  data: CardData,
  qrUri: string,
  logoUri: string | null
): string {
  const { accentColor: accent, associationName, memberName, registrationNumber, membershipId, phoneNumber, membershipYear, paymentDate, status } = data;

  const bottomCells = [
    { label: "Membership Year", value: String(membershipYear) },
    { label: "Payment Date", value: formatDate(paymentDate) },
    { label: "Status", value: status === "active" ? "Active" : "Inactive", color: status === "active" ? "#4ade80" : "#f87171" },
  ]
    .map((cell, i) => {
      const x = 64 + i * 314;
      return `
        <g>
          <text x="${x}" y="556" font-family="InterCard" font-weight="600" font-size="11.5" letter-spacing="2.2" fill="rgba(255,255,255,0.55)">${esc(cell.label.toUpperCase())}</text>
          <text x="${x}" y="586" font-family="InterCard" font-weight="800" font-size="22" fill="${cell.color ?? "#ffffff"}">${esc(cell.value)}</text>
        </g>`;
    })
    .join("");

  return `
<svg width="${CARD_W * CARD_SCALE}" height="${CARD_H * CARD_SCALE}" viewBox="0 0 ${CARD_W} ${CARD_H}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <style>${fontStyles()}</style>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0b1220"/>
      <stop offset="0.55" stop-color="#101a30"/>
      <stop offset="1" stop-color="#0b1220"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${accent}" stop-opacity="0.28"/>
      <stop offset="1" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect width="${CARD_W}" height="${CARD_H}" rx="30" fill="url(#bg)"/>
  <circle cx="880" cy="120" r="300" fill="url(#glow)"/>
  <circle cx="120" cy="600" r="260" fill="url(#glow)"/>
  <circle cx="90" cy="90" r="5" fill="${accent}"/>
  <circle cx="960" cy="90" r="5" fill="${accent}"/>
  <circle cx="960" cy="570" r="5" fill="${accent}"/>
  <rect x="34" y="34" width="${CARD_W - 68}" height="${CARD_H - 68}" rx="24" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="2"/>

  ${logoBlock(logoUri, associationName, accent)}

  <text x="180" y="102" font-family="InterCard" font-weight="800" font-size="30" fill="#ffffff">${esc(associationName)}</text>
  ${label(180, 138, "Membership Card", accent)}

  <line x1="64" y1="188" x2="${CARD_W - 64}" y2="188" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>

  <g font-family="InterCard">
    ${detailLabel(64, 232, "Member Name")}
    <text x="64" y="272" font-weight="800" font-size="36" fill="#ffffff">${esc(memberName)}</text>

    ${detailLabel(64, 330, "Registration Number")}
    <text x="64" y="360" font-weight="600" font-size="22" fill="rgba(255,255,255,0.92)">${esc(registrationNumber)}</text>

    ${detailLabel(64, 414, "Membership ID")}
    <text x="64" y="446" font-weight="800" font-size="26" fill="${accent}">${esc(membershipId)}</text>

    ${detailLabel(64, 500, "Phone")}
    <text x="64" y="530" font-weight="600" font-size="20" fill="rgba(255,255,255,0.92)">${esc(phoneNumber)}</text>
  </g>

  <g>
    <rect x="756" y="204" width="236" height="236" rx="20" fill="#ffffff"/>
    <image x="770" y="218" width="208" height="208" href="${qrUri}" preserveAspectRatio="xMidYMid meet"/>
    <text x="874" y="480" text-anchor="middle" font-family="InterCard" font-weight="600" font-size="13" letter-spacing="2.5" fill="rgba(255,255,255,0.6)">SCAN TO VERIFY</text>
  </g>

  <line x1="64" y1="530" x2="${CARD_W - 64}" y2="530" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>
  ${bottomCells}
</svg>`;
}

function classicTemplate(
  data: CardData,
  qrUri: string,
  logoUri: string | null
): string {
  const { accentColor: accent, associationName, memberName, registrationNumber, membershipId, phoneNumber, membershipYear, paymentDate, status } = data;

  const clabel = (x: number, y: number, text: string) =>
    `<text x="${x}" y="${y}" font-family="InterCard" font-weight="600" font-size="11.5" letter-spacing="2.2" fill="rgba(15,23,42,0.55)">${esc(text.toUpperCase())}</text>`;

  const bottomCells = [
    { label: "Membership Year", value: String(membershipYear) },
    { label: "Payment Date", value: formatDate(paymentDate) },
    { label: "Status", value: status === "active" ? "Active" : "Inactive", color: status === "active" ? "#15803d" : "#dc2626" },
  ]
    .map((cell, i) => {
      const x = 64 + i * 314;
      return `
        <g>
          ${clabel(x, 556, cell.label)}
          <text x="${x}" y="586" font-family="InterCard" font-weight="800" font-size="22" fill="${cell.color ?? "#0f172a"}">${esc(cell.value)}</text>
        </g>`;
    })
    .join("");

  return `
<svg width="${CARD_W * CARD_SCALE}" height="${CARD_H * CARD_SCALE}" viewBox="0 0 ${CARD_W} ${CARD_H}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <style>${fontStyles()}</style>
  </defs>

  <rect width="${CARD_W}" height="${CARD_H}" rx="30" fill="#ffffff"/>
  <rect x="18" y="18" width="${CARD_W - 36}" height="${CARD_H - 36}" rx="22" fill="none" stroke="${accent}" stroke-width="2.5"/>
  <rect x="30" y="30" width="${CARD_W - 60}" height="${CARD_H - 60}" rx="18" fill="none" stroke="rgba(15,23,42,0.14)" stroke-width="1.5"/>
  <rect x="${CARD_W - 200}" y="0" width="200" height="120" fill="${accent}" opacity="0.08"/>
  <rect x="0" y="${CARD_H - 120}" width="200" height="120" fill="${accent}" opacity="0.08"/>

  ${logoBlock(logoUri, associationName, accent)}

  <text x="180" y="102" font-family="InterCard" font-weight="800" font-size="30" fill="#0f172a">${esc(associationName)}</text>
  ${label(180, 138, "Membership Card", accent)}

  <line x1="64" y1="188" x2="${CARD_W - 64}" y2="188" stroke="rgba(15,23,42,0.12)" stroke-width="1.5"/>

  <g font-family="InterCard">
    ${clabel(64, 232, "Member Name")}
    <text x="64" y="272" font-weight="800" font-size="36" fill="#0f172a">${esc(memberName)}</text>

    ${clabel(64, 330, "Registration Number")}
    <text x="64" y="360" font-weight="600" font-size="22" fill="rgba(15,23,42,0.9)">${esc(registrationNumber)}</text>

    ${clabel(64, 414, "Membership ID")}
    <text x="64" y="446" font-weight="800" font-size="26" fill="${accent}">${esc(membershipId)}</text>

    ${clabel(64, 500, "Phone")}
    <text x="64" y="530" font-weight="600" font-size="20" fill="rgba(15,23,42,0.9)">${esc(phoneNumber)}</text>
  </g>

  <g>
    <rect x="756" y="204" width="236" height="236" rx="16" fill="#f8fafc" stroke="rgba(15,23,42,0.12)" stroke-width="1.5"/>
    <image x="770" y="218" width="208" height="208" href="${qrUri}" preserveAspectRatio="xMidYMid meet"/>
    <text x="874" y="480" text-anchor="middle" font-family="InterCard" font-weight="600" font-size="13" letter-spacing="2.5" fill="rgba(15,23,42,0.55)">SCAN TO VERIFY</text>
  </g>

  <line x1="64" y1="530" x2="${CARD_W - 64}" y2="530" stroke="rgba(15,23,42,0.12)" stroke-width="1.5"/>
  ${bottomCells}
</svg>`;
}

/**
 * Renders the full membership-card SVG (embedding fonts, logo and QR).
 */
export async function renderCardSvg(data: CardData): Promise<string> {
  const qrUri = await generateQrDataUri(data.qrContent);
  const logoUri = await logoDataUri(data.logoUrl);
  return data.template === "classic"
    ? classicTemplate(data, qrUri, logoUri)
    : modernTemplate(data, qrUri, logoUri);
}
