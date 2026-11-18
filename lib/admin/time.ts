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
