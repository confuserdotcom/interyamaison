import type { Day } from "@/lib/admin/week";
import type { Business } from "@/lib/business";
import type { Locale } from "@/lib/site";

/**
 * The WhatsApp reply promise next to the order button (CON-390). It is worked out from the
 * atelier's real opening hours (business facts, set in Admin > Settings), in Oujda's time zone, so
 * it never promises a reply the atelier cannot give: inside the hours a quick reply, outside them
 * the moment the atelier is back. It only ever shows text; it sends nothing to anyone.
 */
export const REPLY = {
  /** hours of open time within which the atelier answers a WhatsApp message */
  within: 2,
  /**
   * Days the atelier is shut although the week says open. `MM-DD` repeats every year, `YYYY-MM-DD`
   * is one day (the religious holidays move each year). Test data: Morocco's fixed public holidays,
   * to be confirmed by the owner (CON-390).
   */
  closed: ["01-01", "01-11", "05-01", "07-30", "08-14", "08-20", "08-21", "11-06", "11-18"] as string[],
};

export const TZ = "Africa/Casablanca";

export type ReplyPromise =
  | { kind: "soon"; within: number }
  /** open now, but the reply lands after a break: by this time (rounded up to a quarter hour) */
  | { kind: "by"; inDays: number; day: Day; time: string }
  /** closed now: from when the atelier is back */
  | { kind: "back"; inDays: number; day: Day; time: string };

type Hours = Business["openingHours"];

const SCHEMA_TO_DAY: Record<string, Day> = { Saturday: "sat", Sunday: "sun", Monday: "mon", Tuesday: "tue", Wednesday: "wed", Thursday: "thu", Friday: "fri" };
const SHORT_TO_DAY: Record<string, Day> = { Sat: "sat", Sun: "sun", Mon: "mon", Tue: "tue", Wed: "wed", Thu: "thu", Fri: "fri" };
const WEEK: Day[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]; // getUTCDay order

const minutes = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** the wall clock in Oujda: its date, weekday and minute of the day */
function localNow(now: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now).map((p) => [p.type, p.value]),
  );
  return { ymd: `${parts.year}-${parts.month}-${parts.day}`, day: SHORT_TO_DAY[parts.weekday], min: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** the local date `n` days after `ymd`, and its weekday (calendar arithmetic, no clock involved) */
function plusDays(ymd: string, n: number) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return { ymd: d.toISOString().slice(0, 10), day: WEEK[d.getUTCDay()] };
}

export const closedOn = (ymd: string, closed: string[]) => closed.includes(ymd) || closed.includes(ymd.slice(5));

/**
 * What the atelier can honestly promise at `now`. The reply time is counted in open minutes, so a
 * message at 12:30 before a 13:00 break is answered by 17:30, not "within 2 h". Null when the week
 * has no hours at all (nothing honest to say).
 */
export function replyPromise(hours: Hours, now: Date, opts: { within?: number; closed?: string[] } = {}): ReplyPromise | null {
  const within = opts.within ?? REPLY.within;
  const closed = opts.closed ?? REPLY.closed;
  const byDay = new Map<Day, [number, number][]>();
  for (const h of hours)
    for (const name of h.days) {
      const d = SCHEMA_TO_DAY[name];
      if (d) byDay.set(d, [...(byDay.get(d) ?? []), [minutes(h.opens), minutes(h.closes)]]);
    }
  for (const r of byDay.values()) r.sort((a, b) => a[0] - b[0]);

  const here = localNow(now);
  let left = within * 60;
  let back: ReplyPromise | null = null;
  let openUntil: number | null = null; // the end of the range open right now, if any
  // two weeks is enough to reach the next open day past any run of holidays a shop takes
  for (let n = 0; n < 15; n++) {
    const { ymd, day } = n === 0 ? here : plusDays(here.ymd, n);
    if (closedOn(ymd, closed)) continue;
    for (const [a, b] of byDay.get(day) ?? []) {
      const start = n === 0 ? Math.max(a, here.min) : a;
      if (start >= b) continue;
      if (!back) {
        back = { kind: "back", inDays: n, day, time: hhmm(start) };
        if (n === 0 && a <= here.min) openUntil = b;
      }
      const used = Math.min(left, b - start);
      left -= used;
      if (left > 0) continue;
      const due = start + used;
      if (openUntil === null) return back;
      if (n === 0 && due <= openUntil) return { kind: "soon", within };
      // round up to the quarter hour: a later promise is still a kept one
      return { kind: "by", inDays: n, day, time: hhmm(Math.min(Math.ceil(due / 15) * 15, b)) };
    }
  }
  return openUntil === null ? back : null;
}

const DAY_NAMES: Record<Locale, Record<Day, string>> = {
  fr: { sat: "samedi", sun: "dimanche", mon: "lundi", tue: "mardi", wed: "mercredi", thu: "jeudi", fri: "vendredi" },
  en: { sat: "Saturday", sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday" },
};
/** 16h, 10h30 as the site writes French hours */
const frTime = (t: string) => { const [h, m] = t.split(":"); return `${Number(h)}h${m === "00" ? "" : m}`; };

/** the promise as one plain sentence */
export function replyLine(p: ReplyPromise, lang: Locale): string {
  if (p.kind === "soon") return lang === "fr" ? `Sur WhatsApp, on vous répond en moins de ${p.within} h.` : `On WhatsApp, we reply within ${p.within} hour${p.within === 1 ? "" : "s"}.`;
  const name = DAY_NAMES[lang][p.day];
  if (lang === "fr") {
    const when = p.inDays === 0 ? frTime(p.time) : `${p.inDays === 1 ? "demain" : name} ${frTime(p.time)}`;
    if (p.kind === "by") return p.inDays === 0 ? `Sur WhatsApp, on vous répond avant ${when}.` : `Sur WhatsApp, on vous répond ${p.inDays === 1 ? "demain" : name} avant ${frTime(p.time)}.`;
    return `L’atelier est fermé pour l’instant : on vous répond dès ${when}.`;
  }
  if (p.kind === "by") return p.inDays === 0 ? `On WhatsApp, we reply by ${p.time}.` : `On WhatsApp, we reply by ${p.time} ${p.inDays === 1 ? "tomorrow" : `on ${name}`}.`;
  const when = p.inDays === 0 ? p.time : `${p.inDays === 1 ? "tomorrow" : name} ${p.time}`;
  return `The atelier is closed right now: we reply from ${when}.`;
}
