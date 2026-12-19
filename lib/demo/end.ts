import { localToUtc, todayLocal } from "@/lib/admin/time";
import { addDays } from "@/lib/visits/plan";

/**
 * When a demo ends (CON-310, step 5): every demo row is removed then, by itself. Ends fall at 23 h
 * in Oujda, after the day's work. "Ce soir" too close to 23 h (under an hour left) becomes tomorrow
 * evening, so a demo loaded at 22 h 30 is not gone before it is shown.
 */
export const DEMO_ENDS = ["tonight", "tomorrow", "days3", "days7"] as const;
export type DemoEnd = (typeof DEMO_ENDS)[number];
export const isDemoEnd = (x: unknown): x is DemoEnd => typeof x === "string" && (DEMO_ENDS as readonly string[]).includes(x);

const DAYS: Record<DemoEnd, number> = { tonight: 0, tomorrow: 1, days3: 3, days7: 7 };

export function demoEndsAt(choice: DemoEnd, now: Date = new Date()): Date {
  const day = todayLocal(now);
  const at = (n: number) => localToUtc(`${addDays(day, n)}T23:00`)!;
  const end = at(DAYS[choice]);
  return choice === "tonight" && end.getTime() - now.getTime() < 3600_000 ? at(1) : end;
}
