// How every admin list reads what people type in its search box: one way to fold a word, one way
// to find a phone, one way to turn a name typed by hand into a value the address can hold. Every
// list that filters in memory uses `hits`, so a search finds the same thing on every page.

/** accents and case folded, so "gerard" finds "Gérard" */
export const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").normalize("NFC").toLowerCase();

/**
 * A name as a filter value: "CTM  Messagerie" and "ctm messagerie" are one value, `ctm-messagerie`.
 * Letters of any script stay (a city may be written وجدة); `,` and `:`, which part the address, never do.
 */
export const slugKey = (s: string) =>
  plain(s).replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 58).replace(/-+$/, "");

/** spaces run together, so "Salma  Berrada" typed with two spaces still finds her */
const words = (s: string) => plain(s).replace(/\s+/g, " ").trim();

/** a number's digits without +212, 00212 or the leading 0, so every way of writing it compares the same */
const localDigits = (d: string) => d.replace(/^(00)?212/, "").replace(/^0+/, "");

/**
 * Whether a list row answers a typed search: the words anywhere in one of its texts, or a phone
 * typed any way (06 61 23…, +212661…, 00212…), whichever way the phone itself was written. At least
 * four digits once the leading zeros are gone, or "0002" (a quote's number) would match every phone.
 */
export function hits(q: string, texts: readonly (string | null | undefined)[], phone?: string | null): boolean {
  const s = words(q);
  if (!s) return true;
  if (texts.some((v) => v && words(v).includes(s))) return true;
  if (!phone || !/^[\d\s+.()-]+$/.test(s)) return false;
  const typed = s.replace(/\D/g, "").replace(/^0+/, "");
  const digits = phone.replace(/\D/g, "");
  if (typed.length >= 4 && digits.includes(typed)) return true;
  const short = localDigits(typed);
  return short.length >= 4 && localDigits(digits).includes(short);
}
