"use server";
import { fr } from "@/lib/admin/i18n/core";
import { z } from "zod";
import { requireCan } from "@/lib/auth/session";
import { BOARD } from "@/lib/production/steps";
import { setOrderStep } from "../orders/actions";

/** a team moves a morning's worth at most; past that, one column's "Voir tout" is the right tool */
const MAX = 50;

const Input = z
  .array(z.object({ id: z.string().min(1).max(64), version: z.number().int().nonnegative(), from: z.string(), due: z.string().max(10) }))
  .min(1)
  .max(MAX);

export type AdvanceResult = { moved: number; failed: { id: string; error: string }[] } | { error: string };

/**
 * Moves several board cards to their next column at once (CON-92). Each card goes through the
 * same setOrderStep as its own button: the role check, the version check (a card someone else
 * moved is refused, not overwritten) and the client's e-mail. The browser says which column a
 * card was in, not where it goes: the next column is read from BOARD, so a card moves one step.
 */
export async function advanceOrders(cards: unknown): Promise<AdvanceResult> {
  // the same right as one card's button; checked up front so a refusal costs nothing
  await requireCan("sales.write");
  const parsed = Input.safeParse(cards);
  if (!parsed.success) return { error: fr("Sélection invalide. Rechargez la page.") };
  const failed: { id: string; error: string }[] = [];
  let moved = 0;
  // one after the other: each step sends its own e-mail and a burst would trip the mail provider
  for (const c of parsed.data) {
    const next = BOARD.find((col) => col.status === c.from)?.next;
    if (!next) {
      failed.push({ id: c.id, error: fr("Cette carte n'a pas d'étape suivante.") });
      continue;
    }
    const f = new FormData();
    f.set("id", c.id);
    f.set("version", String(c.version));
    f.set("status", next);
    f.set("due_on", c.due);
    const r = await setOrderStep({ seq: 0 }, f);
    if (r.error) failed.push({ id: c.id, error: r.error });
    else moved++;
  }
  return { moved, failed };
}
