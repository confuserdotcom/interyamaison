import { dateFormat } from "@/lib/intl";

/**
 * The clock on the wall in Oujda, and dates as people say them. One formatter does all the pages'
 * reading of the time: setting one up is the slow part, and three were made for the same moment.
 */
export const TZ = "Africa/Casablanca";

export type OujdaTime = { /** YYYY-MM-DD */ ymd: string; /** Mon, Tue… */ weekday: string; /** minute of the day */ min: number };

let last: { at: number; is: OujdaTime } | null = null;
export function oujdaTime(now: Date): OujdaTime {
  const at = Math.floor(now.getTime() / 60_000);
  if (last?.at === at) return last.is;
  const p: Record<string, string> = {};
  for (const { type, value } of dateFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now)) p[type] = value;
  last = { at, is: { ymd: `${p.year}-${p.month}-${p.day}`, weekday: p.weekday, min: Number(p.hour) * 60 + Number(p.minute) } };
  return last.is;
}

const MONTHS = {
  fr: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
/** the month of a YYYY-MM-DD day, and the day without its zero */
export const monthOf = (ymd: string, lang: "fr" | "en") => MONTHS[lang][Number(ymd.slice(5, 7)) - 1];
export const dayOf = (ymd: string) => String(Number(ymd.slice(8, 10)));
