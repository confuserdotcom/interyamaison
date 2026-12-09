import { toE164 } from "@/lib/admin/phone";

/**
 * A client's stage, worked out from what already happened: requests, quotes,
 * orders and deliveries (CON-88). Nothing is stored, so it is never stale and
 * costs nobody a click. A hand-set stage would be a new column and a new ADR.
 *
 * The rules can change: keep every threshold here, named.
 */

/** a sent quote with no answer for this many days wants a follow-up */
export const QUOTE_CHASE_DAYS = 14;
/** a client stays "Livré" this many days after the last delivery */
export const DELIVERED_DAYS = 60;
/** this many months after the last delivery, the client is worth a call again */
export const REORDER_CHASE_MONTHS = 6;

/** board order, left to right */
export const STAGES = ["new", "quoted", "ordered", "delivered", "follow-up", "inactive"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, { fr: string; en: string }> = {
  new: { fr: "Nouveau contact", en: "New contact" },
  quoted: { fr: "Devis envoyé", en: "Quote sent" },
  ordered: { fr: "En commande", en: "Ordered" },
  delivered: { fr: "Livré", en: "Delivered" },
  "follow-up": { fr: "À relancer", en: "Follow up" },
  inactive: { fr: "Inactif", en: "Inactive" },
};

/** who the event belongs to: a client id, or for a web order (`shop_orders`) only a phone */
type Owner = { clientId: string | null; phone: string | null };

/** the statuses mirror the enums in `supabase/migrations` (requests, quotes, orders, shop orders) */
export type StageEvent = Owner &
  (
    | { kind: "request"; at: string; status: "new" | "waiting" | "quoted" | "won" | "lost" | "spam" }
    | { kind: "quote"; at: string; status: "draft" | "sent" | "accepted" | "declined" | "superseded" }
    | {
        kind: "order";
        at: string;
        status:
          | "new" | "confirmed" | "deposit_paid" | "in_production" | "ready"
          | "out_for_delivery" | "on_hold" | "delivered" | "done" | "cancelled";
        /** when it was handed over; the order date stands in when it is missing */
        deliveredAt: string | null;
      }
  );

const OPEN_REQUEST = new Set(["new", "waiting"]);
const DELIVERED = new Set(["delivered", "done"]);
const DAY = 86_400_000;

export function clientStage(client: { id: string; phone: string | null }, events: readonly StageEvent[], today: Date): Stage {
  const phone = client.phone ? toE164(client.phone) : null;
  // A row tied to a client id is that client's, whatever its phone says.
  // Only a row with no client id (a web order) is matched, by phone.
  const mine = events.filter((e) =>
    e.clientId ? e.clientId === client.id : phone !== null && e.phone !== null && toE164(e.phone) === phone,
  );
  const now = today.getTime();
  const ageDays = (iso: string) => (now - Date.parse(iso)) / DAY;

  if (mine.some((e) => e.kind === "order" && !DELIVERED.has(e.status) && e.status !== "cancelled")) return "ordered";

  const openQuotes = mine.filter((e) => e.kind === "quote" && e.status === "sent");
  if (openQuotes.length) return openQuotes.some((q) => ageDays(q.at) >= QUOTE_CHASE_DAYS) ? "follow-up" : "quoted";

  if (mine.some((e) => e.kind === "request" && OPEN_REQUEST.has(e.status))) return "new";

  const deliveries = mine.flatMap((e) => (e.kind === "order" && DELIVERED.has(e.status) ? [Date.parse(e.deliveredAt ?? e.at)] : []));
  if (deliveries.length) {
    const last = Math.max(...deliveries);
    if ((now - last) / DAY <= DELIVERED_DAYS) return "delivered";
    const chase = new Date(today);
    chase.setUTCMonth(chase.getUTCMonth() - REORDER_CHASE_MONTHS);
    if (last <= chase.getTime()) return "follow-up";
  }
  return "inactive";
}
