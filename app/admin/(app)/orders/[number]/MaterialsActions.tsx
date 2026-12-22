"use client";
import { useT } from "@/app/admin/Providers";
import { useState, useTransition } from "react";
import { UNIT_LABEL, type Unit } from "@/lib/stock/bom";
import { Alert } from "../../../Alert";
import { addByHand, dropReservation, recalcOrder } from "../../stock/actions";

/** recalculate from the designs, add a material by hand, or remove one not cut yet */
export function MaterialsActions({ number, materials, drop }: { number: string; materials?: { id: string; name: string; unit: Unit }[]; drop?: string }) {
  const t = useT();
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [adding, setAdding] = useState(false);
  const [pick, setPick] = useState("");
  const [pending, start] = useTransition();
  const run = (f: () => Promise<{ ok?: string; error?: string }>) => start(async () => {
    const r = await f();
    setMsg(r);
    if (!r.error) setAdding(false);
  });

  if (drop) {
    return (
      <button type="button" className="link-btn" disabled={pending} data-reservation-drop onClick={() => run(() => dropReservation(number, drop))}>
        {t("Retirer")}{msg.error ? ` : ${t(msg.error)}` : ""}
      </button>
    );
  }
  const unit = materials?.find((m) => m.id === pick)?.unit;
  return (
    <div className="stack-s">
      <div className="row">
        <button type="button" className="btn btn-quiet btn-small" disabled={pending} data-materials-recalc onClick={() => run(() => recalcOrder(number))}>{t("Recalculer")}</button>
        {(materials ?? []).length > 0 && (
          <button type="button" className="btn btn-quiet btn-small" aria-expanded={adding} data-materials-add onClick={() => setAdding(!adding)}>{t("Ajouter à la main")}</button>
        )}
      </div>
      {adding && (
        <form className="panel stack-s" data-materials-add-form
          action={(f) => run(() => addByHand(number, String(f.get("material") ?? ""), String(f.get("qty") ?? "")))}>
          <label>
            <span>{t("Matériau")}</span>
            <select name="material" value={pick} onChange={(e) => setPick(e.target.value)} required data-materials-pick>
              <option value="">{t("Choisir")}</option>
              {materials!.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
          <label>
            <span>{t("Quantité")}{unit ? ` (${unit === "piece" ? t("pièces") : t(UNIT_LABEL[unit])})` : ""}</span>

            <input name="qty" inputMode="decimal" autoComplete="off" required data-materials-qty />
          </label>
          <div className="row"><button className="btn btn-small" disabled={pending} data-materials-add-save>{t("Réserver")}</button></div>
        </form>
      )}
      {msg.error && <Alert kind="bad">{t(msg.error)}</Alert>}
      {msg.ok && <Alert kind="ok">{t(msg.ok)}</Alert>}
    </div>
  );
}
