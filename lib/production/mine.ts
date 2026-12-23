import { z } from "zod";
import { STEPS } from "./steps";
import { STAGES } from "./view";
import { PROMISED, promisedOf } from "@/lib/orders/view";

/* The artisan's own list (CON-324), from the database's my_work(): never a price, never a client's name. */

const order = z.object({
  number: z.string(),
  status: z.enum(STAGES),
  due_on: z.string().nullable(),
  city: z.string().nullable(),
  items: z.array(z.object({
    id: z.string(), label: z.string(), detail: z.string().nullable(), qty: z.number(),
    steps: z.array(z.object({ id: z.string(), step: z.enum(STEPS), done_at: z.string().nullable() })),
  })),
});

export type MyOrder = z.infer<typeof order> & { promised: (typeof PROMISED)[number] };
export type MyWorkList = { todo: MyOrder[]; paused: MyOrder[]; ready: MyOrder[]; total: number; late: number };

/** orders shown in full, at most: each one draws a button per step */
export const MINE_MAX = 40;
const READY_MAX = 10;

/** the rows as my_work() gives them (earliest promise first), split into what to make, what waits and what is done */
export function myWork(data: unknown, today: string): MyWorkList {
  const rows = z.array(order).catch([]).parse(data ?? []).map((o): MyOrder => ({
    ...o, promised: promisedOf(o.due_on, o.status === "ready" ? "delivered" : "open", today),
  }));
  const todo = rows.filter((o) => o.status === "confirmed" || o.status === "in_production");
  return {
    todo: todo.slice(0, MINE_MAX),
    paused: rows.filter((o) => o.status === "on_hold").slice(0, READY_MAX),
    // still there, so a step ticked by mistake can be taken back
    ready: rows.filter((o) => o.status === "ready").slice(0, READY_MAX),
    total: todo.length,
    late: todo.filter((o) => o.promised === "overdue").length,
  };
}
