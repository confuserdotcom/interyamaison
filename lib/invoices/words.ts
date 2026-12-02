/**
 * An amount in words, as an invoice states it: "deux mille cinq cent cinquante dirhams".
 * French follows the classic rules (vingt and cent take an s only when multiplied and
 * last, never before mille; "et un" up to soixante et onze); English the plain way.
 */
const FR_UNITS = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix",
  "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
const FR_TENS = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];

/** 0–99; `last`: nothing follows, so quatre-vingts keeps its s */
function fr99(n: number, last: boolean): string {
  if (n < 20) return FR_UNITS[n];
  const t = Math.floor(n / 10), u = n % 10;
  if (t === 7 || t === 9) {
    const base = t === 7 ? "soixante" : "quatre-vingt";
    if (t === 7 && u === 1) return "soixante et onze";
    return `${base}-${FR_UNITS[10 + u]}`;
  }
  if (t === 8) return u === 0 ? (last ? "quatre-vingts" : "quatre-vingt") : `quatre-vingt-${FR_UNITS[u]}`;
  if (u === 0) return FR_TENS[t];
  if (u === 1) return `${FR_TENS[t]} et un`;
  return `${FR_TENS[t]}-${FR_UNITS[u]}`;
}

/** 0–999 */
function fr999(n: number, last: boolean): string {
  const h = Math.floor(n / 100), r = n % 100;
  if (h === 0) return fr99(r, last);
  const hundred = h === 1 ? "cent" : `${FR_UNITS[h]} ${r === 0 && last ? "cents" : "cent"}`;
  return r === 0 ? hundred : `${hundred} ${fr99(r, last)}`;
}

export function frenchNumber(n: number): string {
  if (!Number.isInteger(n) || n < 0) throw new Error("bad_number");
  if (n === 0) return "zéro";
  const parts: string[] = [];
  const millions = Math.floor(n / 1_000_000), thousands = Math.floor(n / 1000) % 1000, rest = n % 1000;
  // million is a noun: "deux cents millions" keeps the s
  if (millions) parts.push(`${fr999(millions, true)} ${millions > 1 ? "millions" : "million"}`);
  // mille is an adjective: "deux cent mille", never "un mille"
  if (thousands) parts.push(thousands === 1 ? "mille" : `${fr999(thousands, false)} mille`);
  if (rest) parts.push(fr999(rest, true));
  return parts.join(" ");
}

const EN_UNITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function en999(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  const tail = r === 0 ? "" : r < 20 ? EN_UNITS[r] : `${EN_TENS[Math.floor(r / 10)]}${r % 10 ? `-${EN_UNITS[r % 10]}` : ""}`;
  return [h ? `${EN_UNITS[h]} hundred` : "", tail].filter(Boolean).join(" ");
}
export function englishNumber(n: number): string {
  if (!Number.isInteger(n) || n < 0) throw new Error("bad_number");
  if (n === 0) return "zero";
  const parts: string[] = [];
  const millions = Math.floor(n / 1_000_000), thousands = Math.floor(n / 1000) % 1000, rest = n % 1000;
  if (millions) parts.push(`${en999(millions)} million`);
  if (thousands) parts.push(`${en999(thousands)} thousand`);
  if (rest) parts.push(en999(rest));
  return parts.join(" ");
}

/** centimes in words: "deux mille cinq cent cinquante dirhams et cinquante centimes" */
export function amountInWords(c: number, lang: string): string {
  const a = Math.abs(Math.trunc(c));
  const dh = Math.floor(a / 100), cts = a % 100;
  if (lang === "en") {
    const main = `${englishNumber(dh)} ${dh === 1 ? "dirham" : "dirhams"}`;
    return cts ? `${main} and ${englishNumber(cts)} ${cts === 1 ? "centime" : "centimes"}` : main;
  }
  // "un million de dirhams": de after a round million
  const n = frenchNumber(dh);
  const main = `${n}${/millions?$/.test(n) ? " de" : ""} ${dh > 1 ? "dirhams" : "dirham"}`;
  return cts ? `${main} et ${frenchNumber(cts)} ${cts > 1 ? "centimes" : "centime"}` : main;
}
