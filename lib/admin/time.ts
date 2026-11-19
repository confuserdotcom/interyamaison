/** Morocco's official zone: UTC+1, but UTC+0 around Ramadan. Never hard-code an offset. */
export const TZ = "Africa/Casablanca";

const parts = (iso: string) => {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const p = Object.fromEntries(f.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return p as Record<"year" | "month" | "day" | "hour" | "minute", string>;
};

/** `01/07/2026 13:00`, in Oujda's time */
export function formatDateTime(iso: string): string {
  const p = parts(iso);
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

/** the calendar day in Oujda, `2026-07-01`, for grouping and reports */
export function dayKey(iso: string): string {
  const p = parts(iso);
  return `${p.year}-${p.month}-${p.day}`;
}

/** minutes Casablanca is ahead of UTC at that instant (60, or 0 around Ramadan) */
function offsetMin(at: number): number {
  const p = parts(new Date(at).toISOString());
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(at / 60_000) * 60_000) / 60_000;
}

/**
 * A `datetime-local` value typed in Oujda (`2026-11-19T10:30`) as the UTC
 * instant it means, or null if it isn't one. The offset is read for that very
 * moment, so a time during Ramadan comes out right too.
 */
export function localToUtc(local: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const naive = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  if (Number.isNaN(naive)) return null;
  let at = naive - offsetMin(naive) * 60_000;
  at = naive - offsetMin(at) * 60_000; // the second pass settles times next to a clock change
  // a date that doesn't exist (month 13, a skipped hour) doesn't come back unchanged
  return utcToLocal(new Date(at).toISOString()) === local ? new Date(at) : null;
}

/** the reverse, for a datetime-local field's value or min: `2026-11-19T10:30` */
export function utcToLocal(iso: string): string {
  const p = parts(iso);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** a calendar day as stored (`2026-12-18`) the way people write it: `18/12/2026` */
export function formatDay(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : day;
}

/** today in Oujda, `2026-11-18`: the default for payment dates */
export const todayLocal = (now: Date = new Date()) => dayKey(now.toISOString());
