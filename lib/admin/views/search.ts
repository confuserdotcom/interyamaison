// What the admin's list views share when they read typed text (CON-173): one way to fold a word,
// one way to turn a name people typed by hand into a value the address can hold.

/** accents and case folded, so "gerard" finds "Gérard" */
export const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").normalize("NFC").toLowerCase();

/**
 * A name as a filter value: "CTM  Messagerie" and "ctm messagerie" are one value, `ctm-messagerie`.
 * Letters of any script stay (a city may be written وجدة); `,` and `:`, which part the address, never do.
 */
export const slugKey = (s: string) =>
  plain(s).replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 58).replace(/-+$/, "");

/** does a search find this row: part of any text, or at least four digits of the phone, typed any way */
export function hits(q: string, texts: readonly (string | null)[], phone: string | null = null): boolean {
  const s = plain(q.trim());
  if (!s) return true;
  if (texts.some((v) => v && plain(v).includes(s))) return true;
  // 0661 23 45 or +212661…: four digits or more, or "0001" would match every phone
  const digits = /^[\d\s+.-]+$/.test(s) ? s.replace(/\D/g, "").replace(/^0+/, "") : "";
  return digits.length >= 4 && (phone ?? "").replace(/\D/g, "").includes(digits);
}
