"use client";

import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState, useTransition } from "react";
import { ArrowRight } from "lucide-react";
import { ConfirmDialog, primaryLook, type RowSelect, SelectBox, SelectionBar, toast, useSelection } from "@/components/admin/ui";
import { advanceOrders } from "./actions";

/** a card that can move on: what the bulk step needs to send, and what to call it */
export type MovableCard = { id: string; number: string; client: string; version: number; from: string; due: string };

const Ctx = createContext<RowSelect | null>(null);

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/**
 * Ticking board cards and moving them on together (CON-92). Only cards with a next column get a
 * box. Moving more than one asks first, because each client gets an e-mail that cannot be taken
 * back; for the same reason the toast has no Annuler.
 */
export function BoardBulk({ cards, children }: { cards: MovableCard[]; children: ReactNode }) {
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

  const run = () =>
    new Promise<void>((done) =>
      start(async () => {
        const picked = ids.map((id) => byId.get(id)!).filter(Boolean);
        const r = await advanceOrders(picked.map(({ id, version, from, due }) => ({ id, version, from, due })));
        if ("error" in r) toast(r.error);
        else if (!r.failed.length) toast(`${plural(r.moved, "commande avancée", "commandes avancées")}. ${r.moved > 1 ? "Les clients sont prévenus" : "Le client est prévenu"} par e-mail.`);
        else {
          const first = byId.get(r.failed[0].id);
          toast(`${plural(r.moved, "commande avancée", "commandes avancées")}, ${plural(r.failed.length, "refusée", "refusées")}. ${first?.number ?? ""} : ${r.failed[0].error}`);
        }
        clear();
        router.refresh();
        done();
      }),
    );

  return (
    <Ctx.Provider value={select}>
      {children}
      <SelectionBar count={count} onClear={clear}>
        <button type="button" className={primaryLook} disabled={busy} onClick={() => (count > 1 ? setAsking(true) : void run())} data-bulk-next>
          {busy ? "…" : "Étape suivante"}
          <ArrowRight aria-hidden="true" size={16} />
        </button>
      </SelectionBar>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={`Avancer ${plural(count, "commande", "commandes")} ?`}
        description="Chaque commande passe à la colonne suivante, et chaque client reçoit un e-mail. Cela ne peut pas être annulé d'ici."
        confirmLabel="Avancer"
        onConfirm={run}
      />
    </Ctx.Provider>
  );
}

/** the box on one card; a card outside BoardBulk, or one with no next column, has none */
export function CardBox({ id }: { id: string }) {
  const select = useContext(Ctx);
  if (!select) return null;
  return (
    <span className="board-box">
      <SelectBox checked={select.on(id)} onToggle={(range) => select.toggle(id, range)} label={select.label(id)} className="m-0" />
    </span>
  );
}
