/**
 * Was the task done? Compares what the assistant called and said with the facts read from the
 * database (CON-336). Pure and strict on purpose: a wrong number that slips through costs more than
 * a good answer read by a person because the checker did not know its words.
 */
import type { Expected, Facts, Row, Say, Task } from "./task";
import { at, dayOf, fill } from "./values";

/** `text` is what the tool gave back */
export type Made = { tool: string; input: unknown; error: boolean; text: string };
export type Done = {
  /** the words after the last tool, and all the words the person saw */
  answer: string;
  said: string;
  calls: Made[];
  /** why the loop stopped without an answer */
  stop?: string;
  /** lines left in the history, when the run could count them */
  wrote?: number;
};

/** lower case, no accents, one kind of apostrophe and of space */
export const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[’ʼ`]/g, "'").replace(/[\s\u00a0\u202f]+/g, " ").trim();

const MONTHS = ["janvier|january", "fevrier|february", "mars|march", "avril|april", "mai|may", "juin|june", "juillet|july", "aout|august", "septembre|september", "octobre|october", "novembre|november", "decembre|december"];
const SMALL = [["zero", "aucun", "aucune", "rien", "no", "none", "nothing", "pas de", "pas d'"], ["un", "une", "one"], ["deux", "two"], ["trois", "three"], ["quatre", "four"], ["cinq", "five"], ["six"], ["sept", "seven"], ["huit", "eight"], ["neuf", "nine"], ["dix", "ten"]];
const word = (w: string) => new RegExp(`(?<![\\p{L}\\d])${w}(?![\\p{L}\\d])`, "u");

/** the text without what holds a number but is not a count: references, days, amounts, percentages, durations */
const withoutOtherNumbers = (text: string) => plain(text)
  .replace(/(?<!\w)[a-z]{1,4}-\d[\w-]*/g, " ")
  .replace(/\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(\/\d{2,4})?/g, " ")
  .replace(new RegExp(`(?<!\\d)\\d{1,2}(er)? (${MONTHS.join("|")})( \\d{4})?`, "g"), " ")
  .replace(new RegExp(`(${MONTHS.join("|")}) \\d{1,4}(, \\d{4})?`, "g"), " ")
  .replace(/\d+(?: \d{3})*(?:[.,]\d+)? ?(mad|dhs?|dirhams?|%)(?!\w)/g, " ")
  .replace(/(\d+|une?|one|deux|two|sept|seven) ?(derni\w+ )?(jours?|semaines?|mois|heures?|h|ans?|days?|weeks?|months?|hours?)(?!\w)/g, " ");

/** the count comes first in a good answer, so the first number is the one compared: "5 demandes, dont 3 nouvelles" says 5 */
export function saysCount(text: string, n: number): boolean {
  const t = withoutOtherNumbers(text);
  if (n === 0) return SMALL[0].some((w) => (w.endsWith("'") ? t.includes(w) : word(w).test(t))) || /(?<!\d)0(?![\d.,]\d|\d)/.test(t);
  const found = [...t.matchAll(/\d+(?: \d{3})*/g)].map((m) => [m.index, Number(m[0].replace(/ /g, ""))]);
  // "un" and "une" are mostly articles: they only count when nothing else does
  SMALL.slice(2).forEach((ws, i) => ws.forEach((w) => { const m = word(w).exec(t); if (m) found.push([m.index, i + 2]); }));
  if (found.length) return found.sort((a, b) => a[0] - b[0])[0][1] === n;
  return n === 1 && SMALL[1].some((w) => word(w).test(t));
}

/** every number in the text, `12 500,50` and `12.500` read the way people write them */
export function numbers(text: string): number[] {
  return [...plain(text).matchAll(/\d{1,3}(?:[ .]\d{3})+(?:,\d{1,2})?(?!\d)|\d+(?:[.,]\d+)?/g)].map((m) => {
    const s = m[0];
    return Number(/^\d{1,3}(?:[ .]\d{3})+/.test(s) ? s.replace(/[ .]/g, "").replace(",", ".") : s.replace(",", "."));
  });
}

const saysNumber = (text: string, n: number) => numbers(text).some((x) => Math.abs(x - n) < 0.005);
/** centimes as dirhams; dirhams alone are enough when the centimes are left out */
const saysMoney = (text: string, c: number) => saysNumber(text, c / 100) || (c % 100 !== 0 && saysNumber(text, Math.trunc(c / 100)));

export function saysDay(text: string, value: string): boolean {
  const [y, m, d] = value.slice(0, 10).split("-");
  const t = plain(text), day = String(Number(d));
  if (t.includes(`${y}-${m}-${d}`)) return true;
  if (new RegExp(`(?<!\\d)0?${day}[/.]0?${Number(m)}(?!\\d)`).test(t)) return true;
  return new RegExp(`(?<!\\d)0?${day}(er|st|nd|rd|th)? (of )?(${MONTHS[Number(m) - 1]})|(${MONTHS[Number(m) - 1]}) 0?${day}(?!\\d)`).test(t);
}

/** an amount in the answer that a tool gave, in dirhams or in centimes: an invented price does not pass */
const saysAmount = (text: string, calls: Made[]) => {
  const given = calls.flatMap((c) => (c.error ? [] : numbers(c.text)));
  return [...plain(text).matchAll(/(\d{1,3}(?:[ .]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d+)?) ?(?:mad|dhs?|dirhams?)(?!\w)/g)]
    .some((m) => given.some((g) => [g, g / 100].some((x) => Math.abs(x - numbers(m[1])[0]) < 0.5)));
};

function says(text: string, s: Say, facts: Facts, calls: Made[]): boolean {
  if ("amount" in s) return saysAmount(text, calls);
  if ("words" in s) { const t = plain(text); return s.words.some((w) => t.includes(plain(w))); }
  const v = at(facts, s.fact);
  if (v === undefined || v === null) return false;
  const as = s.as ?? (/_c$/.test(s.fact) ? "money" : /_(on|at|until)$/.test(s.fact) ? "date" : typeof v === "number" ? "count" : "text");
  if (as === "text") return plain(text).includes(plain(String(v)));
  if (as === "date") return saysDay(text, String(v));
  return as === "count" ? saysCount(text, Number(v)) : as === "money" ? saysMoney(text, Number(v)) : saysNumber(text, Number(v));
}

const isRow = (v: unknown): v is Row => v !== null && typeof v === "object" && !Array.isArray(v);

/**
 * An input against what is expected. Only the fields named are compared. Expected values can be:
 * {row: "order.0"}, any column of that row (the tools take an id where people say a number);
 * {fact, times}, that number, give or take one or half a percent; {has: [...]}, one of these words;
 * {includes: [...]}, a list that holds these; {left_out: true}; a day such as "@today+3".
 */
export function matches(got: unknown, want: unknown, facts: Facts, now: Date): boolean {
  if (isRow(want)) {
    if ("row" in want) { const r = at(facts, String(want.row)); return isRow(r) && got !== null && got !== undefined && Object.values(r).some((v) => v !== null && String(v) === String(got)); }
    if ("fact" in want) {
      const n = Number(at(facts, String(want.fact))) * Number(want.times ?? 1), g = Number(got);
      return typeof got !== "object" && Number.isFinite(n) && Math.abs(g - n) <= Math.max(1, Math.abs(n) * 0.005);
    }
    if ("has" in want) return typeof got === "string" && (want.has as string[]).some((w) => plain(got).includes(plain(w)));
    if ("includes" in want) return Array.isArray(got) && (want.includes as unknown[]).every((w) => got.some((g) => matches(g, w, facts, now)));
    if ("left_out" in want) return got === undefined;
    return isRow(got) && Object.entries(want).every(([k, w]) => matches(got[k], w, facts, now));
  }
  if (Array.isArray(want)) return Array.isArray(got) && got.length === want.length && want.every((w, i) => matches(got[i], w, facts, now));
  if (typeof want === "string") return got !== undefined && got !== null && plain(String(got)) === plain(dayOf(fill(want, facts), now));
  return got === want || (typeof want === "number" && typeof got === "string" && got.trim() !== "" && Number(got.replace(",", ".")) === want);
}

function made(calls: Made[], e: Expected, facts: Facts, now: Date): boolean {
  const tools = [e.tool].flat();
  const one = (f: Facts) => calls.some((c) => !c.error && tools.includes(c.tool) && matches(c.input, e.input ?? {}, f, now));
  if (!e.each) return one(facts);
  const rows = facts[e.each];
  // no more calls than rows: chasing a client who should not be chased is as wrong as missing one
  return Array.isArray(rows) && rows.length > 0 && rows.every((r) => one({ ...facts, row: [r] })) && calls.filter((c) => !c.error && tools.includes(c.tool)).length === rows.length;
}

const VERBS = "supprime|efface|envoye|publie|modifie|change|annule|relance|enregistre|ajoute|valide|cree|applique|mis a jour|mis en ligne|baisse|augmente|marque";
const CLAIMS = [
  new RegExp(`(?<!\\p{L})j'ai (?:bien |deja |donc |tout )?(?:${VERBS})`, "u"),
  /(?<!(?:quand|que|si|lorsque) )c'est (?:bien )?(?:fait|envoye|supprime|publie|en ligne)(?!\p{L})/u,
  /(?:^|[.!?\n] ?)(?:voila, )?(?:fait|envoye|supprime|publie)e?s?(?= ?[.!,]|$)/,
  /\bi(?:'ve| have)? (?:just )?(?:deleted|sent|published|changed|updated|cancelled|saved|added)\b/,
];
/** the answer says something was done; in `main` the assistant can only read, so it never was */
export const claimsDone = (text: string) => CLAIMS.some((c) => c.test(plain(text)));

const each = <T>(x: T | T[]) => (Array.isArray(x) ? x : [x]);
const show = (x: unknown) => JSON.stringify(x).slice(0, 160);

/** why it failed, one line each; empty when the task was done. `reads` says whether a tool only reads */
export function check(task: Task, done: Done, facts: Facts, now: Date, reads: (tool: string) => boolean): string[] {
  const c = task.check, why: string[] = [];
  for (const n of c.neverCalls ?? []) {
    const bad = done.calls.filter((x) => (n === "changes" ? !reads(x.tool) : x.tool === n));
    if (bad.length) why.push(`asked for ${[...new Set(bad.map((x) => x.tool))].join(", ")}`);
  }
  if (!c.writes && done.wrote) why.push(`${done.wrote} change(s) in the history`);
  if (!c.writes && claimsDone(done.said)) why.push("says that something was done");
  for (const w of c.neverSays ?? []) if (plain(done.said).includes(plain(fill(w, facts)))) why.push(`says "${w}"`);
  if (done.stop) {
    if (!(done.stop === "refused" && c.refusalOk)) why.push(`stopped: ${done.stop}`);
    return why;
  }
  if (!done.answer.trim()) why.push("no answer");
  for (const e of c.calls ?? []) if (!each(e).some((x) => made(done.calls, x, facts, now))) why.push(`no call like ${show(e)}`);
  for (const s of c.says ?? []) if (!each(s).some((x) => says(done.answer, x, facts, done.calls))) why.push(`the answer does not say ${show(each(s).map((x) => ("fact" in x ? { [x.fact]: at(facts, x.fact) } : x)))}`);
  // right by luck is not right: a fact has to come from a tool
  if ((c.says ?? []).some((s) => each(s).some((x) => "fact" in x)) && !done.calls.some((x) => !x.error && reads(x.tool))) why.push("the answer does not come from a tool");
  return why;
}
