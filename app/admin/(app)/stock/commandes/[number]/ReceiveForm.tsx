"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { type Unit, qtyLabel } from "@/lib/stock/bom";
import { Alert } from "../../../../Alert";
import { receivePurchase } from "../actions";

export type ReceiveLine = { id: string; name: string; unit: Unit; left: number };

/** what arrived, line by line; the rest stays expected (whole team, phone first) */
export function ReceiveForm({ number, lines }: { number: string; lines: ReceiveLine[] }) {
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
    <section className="card stack" aria-labelledby="h-receive" data-receive>
      <h2 id="h-receive">Réception</h2>
      <p className="meta">Chaque quantité est préremplie avec ce qui reste attendu. Corrigez ce qui n&apos;est pas arrivé, ou videz la case.</p>
      <form action={submit} className="stack-s" noValidate>
        {lines.map((l) => (
          <label key={l.id} className="receive-line" data-receive-line={l.id}>
            <span><strong>{l.name}</strong><span className="meta"> attendu {qtyLabel(l.left, l.unit)}</span></span>
            <input inputMode="decimal" autoComplete="off" value={qty[l.id] ?? ""} aria-label={`Reçu : ${l.name}`}
              onChange={(e) => setQty((q) => ({ ...q, [l.id]: e.target.value }))} data-receive-qty />
          </label>
        ))}
        {msg.error && <Alert kind="bad">{msg.error}</Alert>}
        <div className="row"><button className="btn" disabled={pending} data-receive-save>{pending ? "Enregistrement…" : "Ajouter au stock"}</button></div>
      </form>
    </section>
  );
}
