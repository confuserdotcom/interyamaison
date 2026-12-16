/** lower case, no accents: "Leïla" and "leila" are the same search */
const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** a number's digits without +212, 00212 or the leading 0, so every way of writing it compares the same */
const localDigits = (d: string) => d.replace(/^(00)?212/, "").replace(/^0+/, "");

/**
 * Whether a list row answers a typed search: the words anywhere in one of its texts, or a phone
 * typed any way (06 61 23…, +212661…). At least four digits, or "0001" would match every phone.
 * For lists that filter in memory (Stock, Suppliers, the Inbox; CON-175).
 */
export function matchesSearch(q: string, texts: readonly (string | null | undefined)[], phone?: string | null): boolean {
  const s = plain(q.trim()).replace(/\s+/g, " ");
  if (!s) return true;
  if (texts.some((v) => v && plain(v).includes(s))) return true;
  if (!phone || !/^[\d\s+.()-]+$/.test(s)) return false;
  const typed = s.replace(/\D/g, "");
  const digits = phone.replace(/\D/g, "");
  if (typed.length >= 4 && digits.includes(typed)) return true;
  const short = localDigits(typed);
  return short.length >= 4 && localDigits(digits).includes(short);
}
