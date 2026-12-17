// A little air between the letters of the Arabic calligraphic neon (CON-271). Arabic letters are
// joined: ordinary letter spacing would cut the tube at every join, and browsers ignore it. So the
// joins are stretched, as on a hand-made sign (the kashida, U+0640), and a thin space goes where
// two letters do not join. Only the drawing changes: the words kept, ordered and priced do not.
import type { NeonFont } from "./fonts";

const KASHIDA = "\u0640", THIN = "\u200A";
/** letters that join the one after them */
export const JOINS = /[بتثجحخسشصضطظعغفقكلمنهيئپچڤگـ]/;
export const LETTER = /[\u0620-\u064A\u066E-\u06D3]/;
const MARK = /[\u064B-\u065F\u0670]/;
/** how many kashidas a join gets: in Vibes each is about 5 % of the letters' size. One thin space matches two. */
const STRETCH = 2;

/** `text` as the neon in `font` draws it */
export function neonText(font: NeonFont, text: string): string {
  if (font !== "ruqaa") return text;
  const chars = [...text];
  let out = "", last = "";
  chars.forEach((c, i) => {
    out += c;
    // vowel marks sit on the letter before them: the stretch goes after the marks
    if (!MARK.test(c)) last = c;
    const next = chars[i + 1];
    if (!next || MARK.test(next)) return;
    if (c === " ") { out += THIN.repeat(STRETCH); return; }
    if (!LETTER.test(last) || !LETTER.test(next)) return;
    // lam and alef are written as one sign: never part them
    if (last === "ل" && /[اأإآ]/.test(next)) return;
    // a hamza on the line joins nothing
    out += JOINS.test(last) && next !== "ء" ? KASHIDA.repeat(STRETCH) : THIN;
  });
  return out;
}
