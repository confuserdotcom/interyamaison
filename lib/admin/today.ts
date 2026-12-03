// Today's to-do list (CON-40): everything that waits on the atelier, in one ranked list instead
// of nine cards. Late first, then what is due today, then what comes soon. Pure, so it is tested
// without a database (today.test.ts); the page gathers the rows and turns them into tasks.

export type TaskKind = "request" | "callback" | "quote" | "shop" | "delivery" | "sav" | "review" | "stock";

export type Task = {
  key: string;
  kind: TaskKind;
  /** who or what it is about: a client, a material */
  who: string;
  /** what to do, in a few words */
  what: string;
  href: string;
  /** when it is due (ISO); null when it simply waits on us */
  at: string | null;
  /** the page decides lateness by kind (a request waits too long, a delivery date passed) */
  late: boolean;
  /** a phone number for the quick call and WhatsApp buttons */
  phone?: string | null;
};

export type Bucket = "late" | "today" | "soon";
export const BUCKETS: Bucket[] = ["late", "today", "soon"];

/** a client waiting outranks paperwork, paperwork outranks stock, at the same time */
const WEIGHT: Record<TaskKind, number> = { request: 0, callback: 1, shop: 2, delivery: 3, quote: 4, sav: 5, review: 6, stock: 7 };

export function bucketOf(t: Task, _now: Date, dayEnd: Date): Bucket {
  if (t.late) return "late";
  if (t.at === null || new Date(t.at).getTime() < dayEnd.getTime()) return "today";
  return "soon";
}

export function rankTasks(tasks: Task[], now: Date, dayEnd: Date): { bucket: Bucket; tasks: Task[] }[] {
  const time = (t: Task) => (t.at === null ? Infinity : new Date(t.at).getTime());
  const order = (a: Task, b: Task) => time(a) - time(b) || WEIGHT[a.kind] - WEIGHT[b.kind] || a.key.localeCompare(b.key);
  return BUCKETS.map((bucket) => ({ bucket, tasks: tasks.filter((t) => bucketOf(t, now, dayEnd) === bucket).sort(order) }))
    .filter((g) => g.tasks.length > 0);
}
