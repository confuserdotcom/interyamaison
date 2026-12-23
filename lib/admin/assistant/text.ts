/**
 * How tool results are written for the model (CON-334, ADR 0030): short lines instead of JSON, under
 * one size limit, and text a client wrote marked as data. Pure, tested in text.test.ts.
 */
import { scrubText } from "@/lib/observability/scrub";

/** the most rows in one result */
export const MAX_ROWS = 20;
/**
 * The most characters in one result. The budget is 1,500 tokens; two characters a token is a low
 * guess for French words, names and numbers, so this stays under it.
 */
export const MAX_CHARS = 3000;

/**
 * One short line: a name, a city, a subject. Clients type these too, so no line breaks and no column
 * marks. They also type phone numbers and e-mail addresses anywhere, which the model does not need
 * (CON-342): those become `[phone]` and `[email]`, and the record's own screen shows them.
 */
export function cell(v: unknown, max = 60): string {
  if (v === null || v === undefined) return "";
  const s = scrubText(String(v)).replace(/[\s|\p{Cc}]+/gu, " ").replace(/</g, "‹").replace(/>/g, "›").trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** longer words from a client, marked as such; they cannot write the closing mark themselves */
export const fromClient = (v: string, max = 600): string => `<client_text>${cell(v, max)}</client_text>`;

/** cuts a text that is too long, and says so */
export function fit(text: string, how: string): string {
  if (text.length <= MAX_CHARS) return text;
  const note = `\n[Cut here. ${how}]`;
  return text.slice(0, MAX_CHARS - note.length) + note;
}

/**
 * Rows as lines, as many as fit. `more` says that the database has rows after these. What is left
 * out is always said, with the cursor that continues: nothing is dropped silently.
 */
export function rowsText(o: { title: string; heads: string[]; rows: string[][]; from: number; total: number }): { text: string; shown: number; next: number | null } {
  if (!o.rows.length) return { text: `${o.title}: ${o.total ? `no rows after ${o.from}, ${o.total} in all.` : "nothing found."}`, shown: 0, next: null };
  const head = `${o.title}: ${o.total} in all.\n${o.heads.join(" | ")}`;
  // room for the line that says what is left
  let size = head.length + 120;
  const lines: string[] = [];
  for (const r of o.rows.slice(0, MAX_ROWS)) {
    const line = r.join(" | ");
    if (lines.length && size + line.length + 1 > MAX_CHARS) break;
    lines.push(line);
    size += line.length + 1;
  }
  const end = o.from + lines.length;
  const next = end < o.total ? end : null;
  const left = next === null ? "" : `\n${o.total - end} more: ask again with cursor ${end}, or narrow the filters.`;
  return { text: `${head}\n${lines.join("\n")}${left}`, shown: lines.length, next };
}
