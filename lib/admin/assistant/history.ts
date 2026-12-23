import type { Database } from "@/lib/db/types";
import { cell } from "./text";

type Tables = Database["public"]["Tables"];
/**
 * The columns whose old and new values the history may tell, by table (CON-434). Only states, amounts,
 * dates, quantities and choices from a list, and only what `list` or `get` tells today anyway. Never a
 * name, a contact, a place or a sentence: one that was corrected or erased must not come back from the
 * history. Any other column, a new one too, says "changed" and nothing more.
 */
export const HISTORY: { [T in keyof Tables]?: (keyof Tables[T]["Row"])[] } = {
  requests: ["status", "source", "first_reply_at"],
  quotes: ["status", "total_c", "sent_at", "valid_until"],
  orders: ["status", "agreed_c", "due_on"],
  clients: ["kind", "blocked"],
  shop_orders: ["status", "payment_status", "total_c", "paid_c"],
  deliveries: ["status", "mode", "planned_on", "slot", "install"],
  appointments: ["kind", "status", "starts_at"],
  products: ["category", "active"],
  materials: ["unit", "min_qty", "on_hand"],
  suppliers: ["lead_days", "active"],
  purchase_orders: ["status", "sent_at", "expected_on"],
  invoices: ["kind", "issued_on", "ttc_c", "vat_c"],
  aftersales_cases: ["kind", "status", "warranty_until"],
  reviews: ["stars", "status"],
};

/** columns that say nothing about what a person did */
const NOISE = new Set(["id", "version", "updated_at", "updated_by", "created_at", "created_by"]);

/** the old and new value of the columns in HISTORY; of any other, only that it changed (CON-434) */
export function changes(table: string, before: unknown, after: unknown): string {
  const b = (before ?? {}) as Record<string, unknown>, a = (after ?? {}) as Record<string, unknown>;
  const told: readonly string[] = HISTORY[table as keyof typeof HISTORY] ?? [];
  const say = (v: unknown) => (v === null || v === undefined ? "empty" : cell(v, 50));
  return Object.keys({ ...b, ...a }).filter((f) => !NOISE.has(f) && JSON.stringify(b[f]) !== JSON.stringify(a[f]))
    .map((f) => (told.includes(f) ? `${f}: ${say(b[f])} to ${say(a[f])}` : `${f} changed`)).slice(0, 6).join("; ");
}
