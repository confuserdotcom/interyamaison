"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { type Unit, UNIT_LABEL, parseQty, qtyLabel } from "@/lib/stock/bom";
import { Alert } from "../../../Alert";
import { type CountResult, countStock } from "../commandes/actions";

type Row = { id: string; name: string; detail: string; unit: Unit; on_hand: number };

/**
 * One box per material; only boxes with a number are sent. The expected quantity stays hidden
 * until the count is saved, so the count is what is really there.
 */
export function CountForm({ groups, reason: start }: { groups: { kind: string; label: string; rows: Row[] }[]; reason: string }) {
  const [qty, setQty] = useState<Record<string, string>>({});
  const [reason, setReason] = useState(start);
  const [res, setRes] = useState<CountResult>({});
  const [pending, start2] = useTransition();
  const router = useRouter();
  const typed = Object.values(qty).filter((v) => v.trim()).length;
  const submit = () => start2(async () => {
    const r = await countStock(Object.entries(qty).map(([material, q]) => ({ material, qty: q })), reason);
    setRes(r);
    if (!r.error) { setQty({}); router.refresh(); }
  });
  return (
    <form action={submit} className="stack" noValidate data-count-form>
      {groups.map((g) => (
        <fieldset key={g.kind} className="card count-group" data-count-group={g.kind}>
          <legend>{g.label}</legend>
          {g.rows.map((r) => {
            const v = qty[r.id] ?? "";
            const bad = v.trim() !== "" && parseQty(v) === null;
            return (
              <label key={r.id} className="count-row" data-count-row={r.id} data-changed={v.trim() ? "" : undefined}>
                <span><strong>{r.name}</strong><span className="meta"> {r.detail}, en {UNIT_LABEL[r.unit]}</span></span>
                <input inputMode="decimal" autoComplete="off" value={v} aria-invalid={bad || undefined} aria-label={`Compté : ${r.name}, en ${UNIT_LABEL[r.unit]}`}
                  onChange={(e) => setQty((q) => ({ ...q, [r.id]: e.target.value }))} data-count-qty />
              </label>
            );
          })}
        </fieldset>
      ))}
      <div className="count-bar stack-s">
        <label>
          <span>Raison</span>
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} required data-count-reason />
        </label>
        {res.error && <Alert kind="bad">{res.error}</Alert>}
        {res.diffs && (
          <Alert kind="ok">
            {res.diffs.length === 0
              ? `${res.counted} matériau${res.counted! > 1 ? "x" : ""} compté${res.counted! > 1 ? "s" : ""} : tout correspond.`
              : `${res.counted} compté${res.counted! > 1 ? "s" : ""}, ${res.diffs.length} écart${res.diffs.length > 1 ? "s" : ""} enregistré${res.diffs.length > 1 ? "s" : ""} : ${res.diffs.map((d) => `${d.name} ${d.diff > 0 ? "+" : ""}${qtyLabel(d.diff, d.unit as Unit)}`).join(", ")}.`}
          </Alert>
        )}
        <div className="row">
          <button className="btn" disabled={pending || typed === 0} data-count-save>
            {pending ? "Enregistrement…" : typed ? `Enregistrer ${typed} comptage${typed > 1 ? "s" : ""}` : "Enregistrer l'inventaire"}
          </button>
        </div>
      </div>
    </form>
  );
}
