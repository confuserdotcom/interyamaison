/**
 * Money is whole centimes everywhere (an integer, never a float); these turn
 * it into what people read and type. Dirhams are written the French way:
 * `2 550 MAD`, `2 550,50 MAD`.
 */
const LIMIT = 100_000_000; // 1 000 000 MAD: the database's ceiling for one amount

const group = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/** `2 550 MAD`; cents only when there are some; a minus for money going back */
export function formatMAD(c: number): string {
  const sign = c < 0 ? "−" : "";
  const a = Math.abs(Math.trunc(c));
  const cents = a % 100;
  return `${sign}${group(Math.floor(a / 100))}${cents ? `,${String(cents).padStart(2, "0")}` : ""} MAD`;
}

/** the number alone, for an input field: `2550`, `2550,5` reads back the same */
export function toInput(c: number): string {
  const a = Math.abs(Math.trunc(c));
  const cents = a % 100;
  return `${Math.floor(a / 100)}${cents ? `,${String(cents).padStart(2, "0")}` : ""}`;
}

/**
 * What someone typed (`2 550`, `2550,5`, `2550.50`, `2 550 DH`) as centimes,
 * or null when it isn't an amount. A dot or comma always marks the cents, never
 * thousands. Never parsed as a float, so 0,29 is exactly 29 centimes.
 */
export function parseMAD(input: string): number | null {
  const s = input.replace(/[\s  ]/g, "").replace(/(mad|dhs?|dirhams?)$/i, "").replace(",", ".");
  const m = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const c = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return c <= LIMIT ? c : null;
}

/** a percentage of an amount, rounded half up to the centime (the database does the same) */
export const percentOf = (c: number, pct: number) => Math.floor((c * pct + 50) / 100);
