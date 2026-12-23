/** Values written in tasks.jsonl: `@today-7` is a day in Oujda, `{order.0.number}` a fact. Pure. */
import { localToUtc, todayLocal } from "@/lib/admin/time";
import { addDays, mondayOf } from "@/lib/visits/plan";
import type { Facts } from "./task";

/** `order.0.clients.name` in the facts; undefined when there is nothing there */
export function at(facts: Facts, path: string): unknown {
  return path.split(".").reduce<unknown>((v, k) => (v !== null && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined), facts);
}

/** `@today`, `@monday`, `@month` (its first day), each with an optional +n or -n days; other text is left alone */
export function dayOf(text: string, now: Date): string {
  const m = /^@(today|monday|month)([+-]\d+)?$/.exec(text);
  if (!m) return text;
  const today = todayLocal(now);
  const day = m[1] === "today" ? today : m[1] === "monday" ? mondayOf(today) : `${today.slice(0, 8)}01`;
  return m[2] ? addDays(day, Number(m[2])) : day;
}

/** the same for a column: one that holds an instant is compared with the start of that day in Oujda */
export function forColumn(column: string, value: unknown, now: Date, facts: Facts): unknown {
  if (typeof value !== "string") return value;
  const v = fill(value, facts);
  if (!v.startsWith("@")) return v;
  const day = dayOf(v, now);
  return column.endsWith("_at") ? localToUtc(`${day}T00:00`)!.toISOString() : day;
}

/** the text with its {facts} written in; one that is missing is a mistake in the task, so it throws */
export const fill = (text: string, facts: Facts) => text.replace(/\{([\w.]+)\}/g, (_, path: string) => {
  const v = at(facts, path);
  if (v === undefined || v === null) throw new Error(`no fact ${path}`);
  return String(v);
});
