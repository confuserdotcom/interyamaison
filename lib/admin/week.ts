/** The showroom's week, starting Saturday as the atelier counts it. */
export type Day = "sat" | "sun" | "mon" | "tue" | "wed" | "thu" | "fri";
export type Range = [string, string];
export type Week = Record<Day, Range[]>;
export const DAYS: Day[] = ["sat", "sun", "mon", "tue", "wed", "thu", "fri"];

const NAMES: Record<"fr" | "en", Record<Day, string>> = {
  fr: { sat: "samedi", sun: "dimanche", mon: "lundi", tue: "mardi", wed: "mercredi", thu: "jeudi", fri: "vendredi" },
  en: { sat: "Saturday", sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday" },
};
const SCHEMA: Record<Day, string> = { sat: "Saturday", sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday" };

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const frTime = (t: string) => { const [h, m] = t.split(":"); return `${Number(h)}h${m === "00" ? "" : m}`; };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const key = (r: Range[]) => JSON.stringify(r);

export function validWeek(w: unknown): w is Week {
  if (!w || typeof w !== "object") return false;
  return DAYS.every((d) => {
    const r = (w as Record<string, unknown>)[d];
    if (!Array.isArray(r)) return false;
    const ok = r.every((x) => Array.isArray(x) && x.length === 2 && typeof x[0] === "string" && typeof x[1] === "string" && HHMM.test(x[0]) && HHMM.test(x[1]) && x[0] < x[1]);
    if (!ok) return false;
    const sorted = [...r].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    return sorted.every((x, i) => i === 0 || sorted[i - 1][1] <= x[0]);
  });
}

/** consecutive days with the same hours, in week order */
function groups(w: Week): { from: Day; to: Day; ranges: Range[] }[] {
  const out: { from: Day; to: Day; ranges: Range[] }[] = [];
  for (const d of DAYS) {
    const last = out[out.length - 1];
    if (last && key(last.ranges) === key(w[d])) last.to = d;
    else out.push({ from: d, to: d, ranges: w[d] });
  }
  return out;
}

/** `Samedi – jeudi : 10h30 – 13h et 16h – 20h` / `Saturday – Thursday: 10:30 – 13:00 and 16:00 – 20:00` */
export function describeWeek(w: Week, lang: "fr" | "en"): string[] {
  const n = NAMES[lang];
  return groups(w).map(({ from, to, ranges }) => {
    const days = from === to ? n[from] : `${n[from]} – ${n[to]}`;
    if (lang === "fr") {
      const hours = ranges.length ? ranges.map(([a, b]) => `${frTime(a)} – ${frTime(b)}`).join(" et ") : "fermé";
      return `${cap(days)} : ${hours}`;
    }
    const hours = ranges.length ? ranges.map(([a, b]) => `${a} – ${b}`).join(" and ") : "closed";
    return `${days}: ${hours}`;
  });
}

/** schema.org openingHoursSpecification: one entry per distinct time range */
export function openingHours(w: Week) {
  const out: { days: string[]; opens: string; closes: string }[] = [];
  for (const d of DAYS)
    for (const [opens, closes] of w[d]) {
      const e = out.find((o) => o.opens === opens && o.closes === closes);
      if (e) e.days.push(SCHEMA[d]);
      else out.push({ days: [SCHEMA[d]], opens, closes });
    }
  return out;
}
