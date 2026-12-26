// How much room a neon's words take, reckoned from the letterings' own letter widths (lib/neon/metrics.ts)
// with the layout the 3D sign is drawn with (wordMask in components/studio/NeonModel.tsx), so the sign's
// height follows its words on the server too, where nothing can be drawn (CON-275).
import { type NeonFont, isArabicFont } from "./fonts";
import { ARABIC_CHARS, ARABIC_METRICS, METRICS, METRIC_CHARS } from "./metrics";
import { JOINS, LETTER, neonText } from "./spacing";

/** the layout, in 1/100 of the letters' size; wordMask uses the same numbers */
export const LAYOUT = { line: 78, between: 12, iconSide: 125, iconGap: 28, margin: 0.03 } as const;

type Ink = { w: number; up: number; down: number };
const n36 = (s: string) => parseInt(s, 36);
/** a letter the table does not know counts as an average one */
const UNKNOWN: Ink = { w: 50, up: 70, down: 5 };

function latin(table: string, line: string): Ink {
  return [...line].reduce<Ink>((sum, c) => {
    const i = METRIC_CHARS.indexOf(c) * 4;
    const g = i < 0 ? UNKNOWN : { w: n36(table.slice(i, i + 2)), up: n36(table[i + 2]) * 5, down: n36(table[i + 3]) * 5 };
    return { w: sum.w + g.w, up: Math.max(sum.up, g.up), down: Math.max(sum.down, g.down) };
  }, { w: 0, up: 0, down: 0 });
}

function arabic(table: string, line: string): Ink {
  // vowel marks sit on their letter; lam and alef are written as one
  const chars = [...line.replace(/[\u064B-\u065F\u0670]/g, "").replace(/ل[اأإآ]/g, "ﻻ")];
  const isLetter = (c?: string) => !!c && (c === "ﻻ" || LETTER.test(c));
  return chars.reduce<Ink>((sum, c, k) => {
    const i = ARABIC_CHARS.indexOf(c) * 10;
    const before = k > 0 && JOINS.test(chars[k - 1]) && isLetter(c) && c !== "ء";
    const after = JOINS.test(c) && isLetter(chars[k + 1]) && chars[k + 1] !== "ء";
    const form = (before ? (after ? 2 : 3) : after ? 1 : 0) * 2;
    const g = i < 0 ? UNKNOWN : { w: n36(table.slice(i + form, i + form + 2)), up: n36(table[i + 8]) * 5, down: n36(table[i + 9]) * 5 };
    return { w: sum.w + g.w, up: Math.max(sum.up, g.up), down: Math.max(sum.down, g.down) };
  }, { w: 0, up: 0, down: 0 });
}

/**
 * The lines a sign really has, for its drawing, its size and its price alike (CON-277): no blank line, no
 * space at an end, one space between words, and an accented letter as one letter however it was typed.
 */
export const neonLines = (text: string) => text.normalize("NFC").split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);

/** each line of the sign with its ink: its width, and how far it goes above and below its baseline, in 1/100 of the letters' size */
export const lineInks = (font: NeonFont, text: string): (Ink & { text: string })[] => neonLines(text).map((l) => ({
  text: l,
  ...(isArabicFont(font)
    ? arabic(ARABIC_METRICS[font as keyof typeof ARABIC_METRICS], neonText(font, l))
    : latin(METRICS[font as keyof typeof METRICS], l)),
}));

/** the room the words, and the shape beside them, take: width and height in 1/100 of the letters' size */
export function wordsBox(font: NeonFont, text: string, icon: boolean): { w: number; h: number } | null {
  const lines = lineInks(font, text);
  if (!lines.length) return null;
  let h = lines[0].up;
  for (let i = 1; i < lines.length; i++) h += Math.max(LAYOUT.line, lines[i - 1].down + lines[i].up + LAYOUT.between);
  h += lines.at(-1)!.down;
  return { w: Math.max(...lines.map((l) => l.w)) + (icon ? LAYOUT.iconGap + Math.min(h, LAYOUT.iconSide) : 0), h };
}
