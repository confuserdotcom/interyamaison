"use client";
import { useT } from "@/app/admin/Providers";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { type Unit, qtyLabel } from "@/lib/stock/bom";
import { Alert } from "../../../../Alert";
import { receivePurchase } from "../actions";

export type ReceiveLine = { id: string; name: string; unit: Unit; left: number };

/** what arrived, line by line; the rest stays expected (whole team, phone first) */
export function ReceiveForm({ number, lines }: { number: string; lines: ReceiveLine[] }) {
  const t = useT();
  const fmt = (n: number) => String(n).replace(".", ",");
  const [qty, setQty] = useState<Record<string, string>>(() => Object.fromEntries(lines.map((l) => [l.id, fmt(l.left)])));
  const [msg, setMsg] = useState<{ error?: string }>({});
  const [pending, start] = useTransition();
  const router = useRouter();
  const submit = () => start(async () => {
    const r = await receivePurchase(number, lines.map((l) => ({ line: l.id, qty: qty[l.id] ?? "" })));
    if (r.ok) router.replace(`/admin/stock/commandes/${number}?ok=${r.ok}`, { scroll: false });
    else setMsg(r);
  });
  return (
    <section className="card stack" aria-labelledby="h-receive" id="reception" data-receive>
      <h2 id="h-receive">{t("Réception")}</h2>
      <p className="meta">{t("Chaque quantité est préremplie avec ce qui reste attendu. Corrigez ce qui n'est pas arrivé, ou videz la case.")}</p>
      <form action={submit} className="stack-s" noValidate>
        {lines.map((l) => (
          <label key={l.id} className="receive-line" data-receive-line={l.id}>
            <span><strong>{l.name}</strong><span className="meta"> {t("attendu {qty}", { qty: qtyLabel(l.left, l.unit, t) })}</span></span>
            <input inputMode="decimal" autoComplete="off" value={qty[l.id] ?? ""} aria-label={t("Reçu : {name}", { name: l.name })}
              onChange={(e) => setQty((q) => ({ ...q, [l.id]: e.target.value }))} data-receive-qty />
          </label>
        ))}
        {msg.error && <Alert kind="bad">{t(msg.error)}</Alert>}

        <div className="row"><button className="btn btn-quiet" disabled={pending} data-receive-save>{pending ? t("Enregistrement…") : t("Ajouter au stock")}</button></div>
      </form>
    </section>
  );
}
