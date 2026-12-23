"use client";

import { useT } from "@/app/admin/Providers";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState, useTransition } from "react";
import { ArrowRight } from "lucide-react";
import { ConfirmDialog, primaryLook, type RowSelect, SelectionBar, toast, useSelection } from "@/components/admin/ui";
import { MOVE_MAX } from "@/lib/production/view";
import { advanceOrders } from "./actions";

/** a row that can move on: what the bulk step needs to send, and what to call it */
export type MovableCard = { id: string; number: string; client: string; version: number; from: string; due: string };

const Ctx = createContext<RowSelect | null>(null);

/**
 * Ticking orders and moving them on together (CON-92). Only those with a next stage get a box.
 * The header box can tick more than the server takes at once (MOVE_MAX): the bar then says so
 * and waits, rather than send a move that would be refused. Moving more than one asks first, because a message cannot be taken
 * back; for the same reason the toast has no Annuler. `tells` says whether messages go out at all:
 * without a sender nobody hears of the move, and with one only the clients who can be reached do (CON-437).
 */
export function BoardBulk({ cards, tells, children }: { cards: MovableCard[]; tells: boolean; children: ReactNode }) {
  const t = useT();
  const order = useMemo(() => cards.map((c) => c.id), [cards]);
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const name = useCallback((id: string) => {
    const c = byId.get(id);
    return c ? `${c.number} ${c.client}` : "";
  }, [byId]);
  const { select, ids, count, clear } = useSelection(order, name);
  const [asking, setAsking] = useState(false);
  const [busy, start] = useTransition();
  const router = useRouter();
  const tooMany = count > MOVE_MAX;

  const run = () =>
    new Promise<void>((done) =>
      start(async () => {
        const picked = ids.map((id) => byId.get(id)!).filter(Boolean);
        const r = await advanceOrders(picked.map(({ id, version, from, due }) => ({ id, version, from, due })));
        if ("error" in r) toast.error(t(r.error));
        else if (!r.failed.length) toast(`${t.n(r.moved, "{n} commande avancée", "{n} commandes avancées")}. ${tells ? t("Les clients joignables par e-mail ou WhatsApp sont prévenus.") : t("Aucun message n'est parti : prévenez les clients vous-même.")}`);
        else {
          const first = byId.get(r.failed[0].id);
          toast.warning(`${t.n(r.moved, "{n} commande avancée", "{n} commandes avancées")}, ${t.n(r.failed.length, "{n} refusée", "{n} refusées")}. ${first?.number ?? ""} : ${t(r.failed[0].error)}`);
        }
        clear();
        router.refresh();
        done();
      }),
    );

  return (
    <Ctx.Provider value={cards.length ? select : null}>
      {children}
      <SelectionBar count={count} onClear={clear}>
        {tooMany && <span className="text-[var(--color-text-secondary)]" role="status" data-bulk-max>{t("{n} à la fois au plus", { n: MOVE_MAX })}</span>}
        <button type="button" className={primaryLook} disabled={busy || tooMany} onClick={() => (count > 1 ? setAsking(true) : void run())} data-bulk-next>
          {busy ? "…" : t("Étape suivante")}
          <ArrowRight aria-hidden="true" size={16} />
        </button>
      </SelectionBar>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t.n(count, "Avancer {n} commande ?", "Avancer {n} commandes ?")}

        description={tells
          ? t("Chaque commande passe à la colonne suivante, et les clients joignables par e-mail ou WhatsApp sont prévenus. Cela ne peut pas être annulé d'ici.")
          : t("Chaque commande passe à la colonne suivante. Aucun message ne part, ni e-mail ni WhatsApp : prévenez les clients vous-même.")}
        confirmLabel={t("Avancer")}
        onConfirm={run}
      />
    </Ctx.Provider>
  );
}

/** the selection, for the list to draw its boxes; null when nothing shown can move on */
export const useBoardSelect = () => useContext(Ctx);
