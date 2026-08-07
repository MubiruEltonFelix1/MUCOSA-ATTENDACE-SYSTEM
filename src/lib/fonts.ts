import {
  FONT_REGULAR_B64,
  FONT_SEMIBOLD_B64,
  FONT_EXTRABOLD_B64,
} from "@/lib/cards/font-data";

/**
 * Inter font weights shared by the card and receipt renderers (satori).
 * The font bytes are bundled into the app — no runtime filesystem access.
 */
export const RENDER_FONTS = [
  { name: "InterCard", data: Buffer.from(FONT_REGULAR_B64, "base64"), weight: 400 as const, style: "normal" as const },
  { name: "InterCard", data: Buffer.from(FONT_SEMIBOLD_B64, "base64"), weight: 600 as const, style: "normal" as const },
  { name: "InterCard", data: Buffer.from(FONT_EXTRABOLD_B64, "base64"), weight: 800 as const, style: "normal" as const },
];
