import { z } from "zod";
import { type Vars, fr } from "@/lib/admin/i18n/core";
import { BOARD } from "@/lib/production/steps";
import { MOVE_MAX } from "@/lib/production/view";
import { moveOrderStep } from "../orders/order";
import { type Outcome, command } from "../types";

type Card = { id: string; version: number; from: string };
type Failed = { id: string; error: string; vars?: Vars };

const NO_NEXT = fr("Cette carte n'a pas d'étape suivante.");
const nextOf = (from: string) => BOARD.find((col) => col.status === from)?.next ?? null;

/** why one card did not move, as the batch reports it */
function why(id: string, o: Exclude<Outcome<unknown>, { ok: true }>): Failed {
  if ("conflict" in o) return { id, error: o.conflict, vars: o.vars };
  if ("invalid" in o) return { id, error: o.invalid, vars: o.vars };
  if ("failed" in o) return { id, error: o.failed };
  return { id, error: fr("Page périmée. Rechargez-la.") };
}

/**
 * Several board cards to their next column at once (CON-92), each through orders.move_step: the
 * version check (a card someone else moved is refused, not overwritten) and the client's message.
 * The caller says which column a card was in, not where it goes: the next one is read from BOARD,
 * so a card moves one step. Each move can tell a client, so this `sends`.
 */
export const advanceOrders = command<{ cards: Card[] }, { moved: number; failed: Failed[] }>({
  name: "production.advance",
  cap: "sales.write",
  rung: "tap",
  sends: true,
  label: { fr: "Avancer des commandes à l'étape suivante de l'atelier", en: "Move orders to the next workshop stage" },
  input: z.object({ cards: z.array(z.object({ id: z.uuid(), version: z.number().int().nonnegative(), from: z.string().max(40) })).min(1).max(MOVE_MAX) }),
  async preview(ctx, { cards }) {
    const moves: unknown[] = [];
    const failed: Failed[] = [];
    for (const c of cards) {
      const next = nextOf(c.from);
      if (!next) { failed.push({ id: c.id, error: NO_NEXT }); continue; }
      const o = await moveOrderStep.preview!(ctx, { id: c.id, version: c.version, status: next });
      if (o.ok) moves.push(o.value);
      else failed.push(why(c.id, o));
    }
    return { ok: true, value: { moves, failed } };
  },
  async run(ctx, { cards }) {
    const failed: Failed[] = [];
    let moved = 0;
    for (const c of cards) {
      const next = nextOf(c.from);
      if (!next) { failed.push({ id: c.id, error: NO_NEXT }); continue; }
      const o = await moveOrderStep.run(ctx, { id: c.id, version: c.version, status: next });
      if (o.ok) moved++;
      else failed.push(why(c.id, o));
    }
    if (moved) ctx.refresh.path("/admin/production");
    return { ok: true, value: { moved, failed } };
  },
});
