/**
 * Number and date formatters, each made once. Setting one up costs a phone about a millisecond (it
 * loads the language's rules); using it costs microseconds. Same arguments, same formatter.
 */
const kept = new Map<string, unknown>();
function once<T>(kind: string, lang: string, options: object | undefined, make: () => T): T {
  const key = `${kind}${lang}${options ? JSON.stringify(options) : ""}`;
  let f = kept.get(key) as T | undefined;
  if (!f) kept.set(key, f = make());
  return f;
}
export const numberFormat = (lang: string, options?: Intl.NumberFormatOptions) => once("n", lang, options, () => new Intl.NumberFormat(lang, options));
export const dateFormat = (lang: string, options?: Intl.DateTimeFormatOptions) => once("d", lang, options, () => new Intl.DateTimeFormat(lang, options));
