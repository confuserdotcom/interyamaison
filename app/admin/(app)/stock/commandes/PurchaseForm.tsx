"use client";
import { useT } from "@/app/admin/Providers";
import { Plus, Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import { UNIT_LABEL, type Unit } from "@/lib/stock/bom";
import type { LineIn } from "@/lib/stock/purchase";
import { Alert } from "../../../Alert";
import { type PurchaseState, type PurchaseTyped, savePurchase } from "./actions";

export type MaterialOpt = { id: string; name: string; unit: Unit; cost: string; supplier_id: string | null };
export type PurchaseValues = PurchaseTyped & { id?: string; version?: number };

const empty = (): LineIn => ({ material: "", qty: "", cost: "" });

/** write a purchase order, or change a draft (manager) */
export function PurchaseForm({ v, suppliers, materials }: { v: PurchaseValues; suppliers: { id: string; name: string }[]; materials: MaterialOpt[] }) {
  const [state, action, pending] = useActionState<PurchaseState, FormData>(savePurchase, { seq: 0 });
  // after a refusal the form remounts with what was typed (React empties a form after its action)
  const shown = state.values ? { ...v, ...state.values } : v;
  return <Fields key={state.seq} v={shown} state={state} action={action} pending={pending} suppliers={suppliers} materials={materials} />;
}

function Fields({ v, state, action, pending, suppliers, materials }: {
  v: PurchaseValues; state: PurchaseState; action: (f: FormData) => void; pending: boolean;
  suppliers: { id: string; name: string }[]; materials: MaterialOpt[];
}) {
  const t = useT();
  const [rows, setRows] = useState<LineIn[]>(v.lines.length ? v.lines : [empty()]);
  const [supplier, setSupplier] = useState(v.supplier);
  const set = (i: number, patch: Partial<LineIn>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const pick = (i: number, id: string) => {
    const m = materials.find((x) => x.id === id);
    // the material's last price as a start; a price already typed stays
    set(i, { material: id, ...(m && !rows[i].cost ? { cost: m.cost } : {}) });
  };
  // this supplier's materials first, then the rest
  const sorted = [...materials].sort((a, b) => Number(b.supplier_id === supplier) - Number(a.supplier_id === supplier) || a.name.localeCompare(b.name, "fr"));

  return (
    <form action={action} className="card stack" noValidate data-purchase-form={v.id ?? "new"}>
      {v.id && <input type="hidden" name="id" value={v.id} />}
      <input type="hidden" name="version" value={v.version ?? 0} />
      <div className="grid-2">
        <label>
          <span>{t("Fournisseur")}</span>
          <select name="supplier" value={supplier} onChange={(e) => setSupplier(e.target.value)} required data-purchase-supplier>
            <option value="">{t("Choisir…")}</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label>
          <span>{t("Livraison souhaitée le (facultatif)")}</span>
          <input type="date" name="expected" defaultValue={v.expected} data-purchase-expected />
        </label>
      </div>

      <fieldset className="stack-s">
        <legend>{t("Lignes")}</legend>
        <ol className="purchase-lines" data-purchase-lines>
          {rows.map((r, i) => {
            const m = materials.find((x) => x.id === r.material);
            const bad = state.row === i;
            return (
              <li key={i} className="purchase-line" data-purchase-line={i} data-bad={bad ? "" : undefined}>
                <label className="pl-what">
                  <span>{t("Matériau")}</span>
                  <select name="material" value={r.material} onChange={(e) => pick(i, e.target.value)} data-line-material>
                    <option value="">{t("Choisir…")}</option>
                    {sorted.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </select>
                </label>
                <label className="pl-qty">
                  <span>{t("Quantité")}{m ? ` (${t(UNIT_LABEL[m.unit])})` : ""}</span>
                  <input name="qty" inputMode="decimal" autoComplete="off" value={r.qty} onChange={(e) => set(i, { qty: e.target.value })} data-line-qty />
                </label>
                <label className="pl-cost">
                  <span>{t("Prix à l'unité, MAD")}</span>
                  <input name="cost" inputMode="decimal" autoComplete="off" value={r.cost} onChange={(e) => set(i, { cost: e.target.value })} placeholder={t("à confirmer")} data-line-cost />
                </label>
                <button type="button" className="btn btn-quiet btn-small pl-drop" aria-label={t("Retirer la ligne {n}", { n: i + 1 })} disabled={rows.length === 1}
                  onClick={() => setRows((x) => x.filter((_, j) => j !== i))} data-line-drop>
                  <Trash2 aria-hidden="true" strokeWidth={1.75} />
                </button>
              </li>
            );
          })}
        </ol>
        <div className="row">
          <button type="button" className="btn btn-quiet btn-small" onClick={() => setRows((x) => [...x, empty()])} disabled={rows.length >= 100} data-line-add>
            <Plus aria-hidden="true" strokeWidth={1.75} />{t("Ajouter une ligne")}
          </button>
        </div>
      </fieldset>

      <label>
        <span>{t("Note pour le fournisseur (facultatif)")}</span>
        <textarea name="note" rows={2} maxLength={500} defaultValue={v.note} data-purchase-note />
      </label>
      {state.error && <Alert kind="bad">{state.row != null ? t("Ligne {n} : {error}", { n: state.row + 1, error: t(state.error) }) : t(state.error)}
</Alert>}
      <div className="row">
        {/* outlined on the order's own page, where the header has the solid button (CON-254) */}
        <button className={v.id ? "btn btn-quiet" : "btn"} disabled={pending} data-purchase-save>{pending ? t("Enregistrement…") : v.id ? t("Enregistrer le bon") : t("Créer le bon")}</button>
      </div>
    </form>
  );
}
