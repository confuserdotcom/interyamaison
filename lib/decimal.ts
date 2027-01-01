/**
 * A size or a weight as people write it: "1,5" in French, "1.5" in English, thousands grouped, at
 * most `max` decimals and at least `min`. The same text as Intl.NumberFormat (a test compares them),
 * without its slow start on a phone. For amounts of money, see `mad` in lib/shop/money.ts.
 */
export function decimal(n: number, lang: string, max: number, min = 0): string {
  // rounded on the digits as they are written, so 1.005 gives 1.01, not 1
  const [units, rest = ""] = String(Math.abs(n)).split(".");
  const cut = (Number(units + rest.slice(0, max).padEnd(max, "0")) + (rest[max] >= "5" ? 1 : 0)) / 10 ** max;
  const [whole, part = ""] = String(cut).split(".");
  const fr = lang === "fr", digits = part.padEnd(min, "0");
  return (n < 0 && cut ? "-" : "") + whole.replace(/\B(?=(\d{3})+$)/g, fr ? "\u202f" : ",") + (digits && (fr ? "," : ".") + digits);
}
