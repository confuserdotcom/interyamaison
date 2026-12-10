/**
 * Phone numbers as the admin stores them: E.164 (`+212612345678`).
 * Accepts the ways Moroccans write numbers: 06…, +212 6…, +212 (0)6…, 00212…, 212….
 */
export function toE164(input: string): string | null {
  let d = input.replace(/\(0\)/g, "").replace(/[^\d+]/g, "");
  if (d.lastIndexOf("+") > 0) return null;
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "212" + d.slice(1);
  if (d.startsWith("212")) {
    const national = d.slice(3).replace(/^0/, "");
    return /^[5-8]\d{8}$/.test(national) ? `+212${national}` : null;
  }
  return /^[1-9]\d{7,14}$/.test(d) ? `+${d}` : null;
}

/** digits only, as wa.me wants them */
export const waDigits = (e164: string) => e164.replace(/^\+/, "");

/** `06 12 34 56 78` for Moroccan numbers, E.164 otherwise */
export function formatPhone(e164: string): string {
  const m = /^\+212(\d{9})$/.exec(e164);
  if (!m) return e164;
  return ("0" + m[1]).replace(/(\d{2})(?=\d)/g, "$1 ");
}

/** `+212 713-520615`, as the public site has always shown numbers */
export function formatPhoneIntl(e164: string): string {
  const m = /^\+212(\d{3})(\d{6})$/.exec(e164);
  return m ? `+212 ${m[1]}-${m[2]}` : e164;
}

/**
 * An `ilike` pattern that finds an E.164 number in free text, however it was typed (`06 12…`,
 * `+212 6-12…`): the national digits with anything between them. It can over-match, so the
 * caller checks each hit with `toE164`. Digits only, so it is safe inside a PostgREST filter.
 */
export function phoneLike(e164: string): string | null {
  const d = e164.startsWith("+212") ? e164.slice(4) : e164.replace(/\D/g, "");
  return /^\d{6,15}$/.test(d) ? `%${d.split("").join("%")}%` : null;
}
