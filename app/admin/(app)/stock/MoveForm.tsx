"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { UNIT_LABEL, type Unit } from "@/lib/stock/bom";
import { Alert } from "../../Alert";
import { moveStock } from "./actions";

const WORDS = {
  receive: { btn: "Recevoir", qty: "Quantité reçue", help: "Ce qui arrive du fournisseur.", go: "Ajouter au stock" },
  adjust: { btn: "Corriger", qty: "Différence", help: "Par exemple -2 pour deux de moins (casse), 3 pour trois de plus.", go: "Enregistrer la correction" },
  count: { btn: "Compter", qty: "Quantité sur l'étagère", help: "Ce que vous comptez maintenant ; l'écart est enregistré.", go: "Enregistrer l'inventaire" },
} as const;
type K = keyof typeof WORDS;

/** receive, correct or count one material, inline in the list (phone first) */
export function MoveForm({ id, version, unit, name }: { id: string; version: number; unit: Unit; name: string }) {
  const [open, setOpen] = useState<K | null>(null);
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();
  const router = useRouter();

  const submit = (f: FormData) => {
    if (!open) return;
    start(async () => {
      const r = await moveStock(id, version, open, String(f.get("qty") ?? ""), String(f.get("cost") ?? ""), String(f.get("reason") ?? ""));
      setMsg(r);
      if (r.ok) {
        setOpen(null);
        // the list is paged (D6): name the material just moved so it stays on screen when it leaves the low group
        const u = new URL(window.location.href);
        u.searchParams.set("vu", id);
        router.replace(`${u.pathname}${u.search}`, { scroll: false });
      }
    });
  };

  return (
    <div className="stack-s" data-move={id}>
      <div className="list-actions">
        {(Object.keys(WORDS) as K[]).map((k) => (
          <button key={k} type="button" className="btn btn-quiet btn-small" aria-expanded={open === k} data-move-open={k}
            onClick={() => { setOpen(open === k ? null : k); setMsg({}); }}>
            {WORDS[k].btn}
          </button>
        ))}
      </div>
      {open && (
        <form action={submit} className="panel stack-s" aria-label={`${WORDS[open].btn} : ${name}`} data-move-form={open}>
          <label>
            <span>{WORDS[open].qty} ({UNIT_LABEL[unit]})</span>
            <span className="help">{WORDS[open].help}</span>
            <input name="qty" inputMode="decimal" autoComplete="off" required data-move-qty autoFocus />
          </label>
          {open === "receive" ? (
            <>
              <label>
                <span>Prix à l&apos;unité, en MAD (facultatif)</span>
                <input name="cost" inputMode="decimal" autoComplete="off" data-move-cost />
              </label>
              <label>
                <span>Note (facultatif)</span>
                <input name="reason" maxLength={300} placeholder="Bon de livraison, facture…" data-move-reason />
              </label>
            </>
          ) : (
            <label>
              <span>Raison</span>
              <input name="reason" maxLength={300} required placeholder={open === "count" ? "Inventaire du mois" : "Casse, erreur de saisie…"} data-move-reason />
            </label>
          )}
          <div className="row">
            <button className="btn" disabled={pending} data-move-save>{pending ? "Enregistrement…" : WORDS[open].go}</button>
            <button type="button" className="btn btn-quiet" onClick={() => setOpen(null)}>Fermer</button>
          </div>
        </form>
      )}
      {msg.error && <Alert kind="bad">{msg.error}</Alert>}
      {msg.ok && <Alert kind="ok">{msg.ok}</Alert>}
    </div>
  );
}
