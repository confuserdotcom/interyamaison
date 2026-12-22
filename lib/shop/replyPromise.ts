// The WhatsApp reply promise next to « Commander » (CON-390, owner's decision 2026-12-22: it follows
// the atelier's real working hours). Inside the hours: we reply within the promised hours. Outside,
// or too close to closing for the promise to hold: when the atelier is back. The hours are the ones
// the admin keeps (lib/businessFacts.ts, `openingHours`), read in Oujda's time zone.

export type Period = { days: string[]; opens: string; closes: string };
export type Reply = { open: true } | { open: false; when: "today" | "tomorrow" | "later"; day: string; at: string };

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const TZ = "Africa/Casablanca";
/** less time than this before closing, and a reply "within 2 h" may not come before the doors shut */
export const LAST_CALL_MIN = 30;

const minutes = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

/** the weekday and the minute of the day in Oujda, whatever the visitor's own clock says */
function oujda(now: Date): { day: number; min: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { day: DAYS.indexOf(get("weekday")), min: Number(get("hour")) * 60 + Number(get("minute")) };
}

export function replyAt(now: Date, hours: Period[]): Reply {
  const { day, min } = oujda(now);
  const today = hours.filter((p) => p.days.includes(DAYS[day]));
  if (today.some((p) => min >= minutes(p.opens) && min <= minutes(p.closes) - LAST_CALL_MIN)) return { open: true };
  // the next opening, from now on, over the coming week
  for (let d = 0; d < 8; d++) {
    const wd = (day + d) % 7;
    const starts = hours.filter((p) => p.days.includes(DAYS[wd])).map((p) => p.opens).sort((a, b) => minutes(a) - minutes(b));
    const next = starts.find((s) => d > 0 || minutes(s) > min);
    if (next) return { open: false, when: d === 0 ? "today" : d === 1 ? "tomorrow" : "later", day: DAYS[wd], at: next };
  }
  // no hours at all: say nothing precise rather than promise a time
  return { open: false, when: "later", day: "", at: "" };
}

const FR_DAYS: Record<string, string> = { Sunday: "dimanche", Monday: "lundi", Tuesday: "mardi", Wednesday: "mercredi", Thursday: "jeudi", Friday: "vendredi", Saturday: "samedi" };
const frTime = (hhmm: string) => { const [h, m] = hhmm.split(":"); return `${Number(h)} h${m === "00" ? "" : ` ${m}`}`; };
const enTime = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`; };

/** the line shown, in the page's language */
export function replyLine(r: Reply, callbackHours: number, lang: "fr" | "en"): string {
  if (r.open) return lang === "fr" ? `On vous répond sur WhatsApp en moins de ${callbackHours} h.` : `We reply on WhatsApp within ${callbackHours} hours.`;
  if (!r.at) return lang === "fr" ? "L’atelier est fermé : on vous répond à la réouverture." : "The atelier is closed: we reply when it reopens.";
  if (lang === "fr") {
    const when = r.when === "today" ? "" : r.when === "tomorrow" ? "demain " : `${FR_DAYS[r.day]} `;
    return `L’atelier est fermé : on vous répond ${when}dès ${frTime(r.at)}.`;
  }
  const when = r.when === "today" ? "" : r.when === "tomorrow" ? "tomorrow " : `on ${r.day} `;
  return `The atelier is closed: we reply ${when}from ${enTime(r.at)}.`;
}
