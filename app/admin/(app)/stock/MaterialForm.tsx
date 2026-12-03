"use client";
import { useActionState, useState } from "react";
import { KIND_LABEL, KIND_UNIT, MATERIAL_KINDS, type MaterialKind, UNITS, UNIT_LABEL, type Unit, isKind, isUnit } from "@/lib/stock/bom";
import { VARIANTS } from "@/lib/stock/form";
import { Alert } from "../../Alert";
import { Field } from "../../Field";
import { type MaterialState, saveMaterial } from "./actions";

export type MaterialValues = {
  id?: string; version?: number; name: string; kind: MaterialKind; variant: string; unit: Unit; cost: string;
  min: string; supplier: string; note: string; active: boolean; locked: boolean; on_hand?: string;
};

/** the manager's form: what it is, how it is counted, what it costs, when to reorder */
export function MaterialForm({ v, suppliers }: { v: MaterialValues; suppliers: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<MaterialState, FormData>(saveMaterial, { seq: 0 });
  const t = state.values;
  // after a refusal, show what was typed: the fields remount with it (React empties a form after its action)
  const shown: MaterialValues = t ? {
    ...v, name: t.name, variant: t.variant, cost: t.cost, min: t.min, supplier: t.supplier, note: t.note, on_hand: t.on_hand,
    kind: !v.locked && isKind(t.kind) ? t.kind : v.kind, unit: !v.locked && isUnit(t.unit) ? t.unit : v.unit,
    active: v.id ? t.active : v.active,
  } : v;
  return <Fields key={state.seq} v={shown} suppliers={suppliers} state={state} action={action} pending={pending} />;
}

function Fields({ v, suppliers, state, action, pending }: {
  v: MaterialValues; suppliers: { id: string; name: string }[]; state: MaterialState; action: (f: FormData) => void; pending: boolean;
}) {
  const [kind, setKind] = useState<MaterialKind>(v.kind);
  const [unit, setUnit] = useState<Unit>(v.unit);
  const e = state.errors ?? {};
  const variants = VARIANTS[kind];
  const isNew = !v.id;

  return (
    <form action={action} className="card stack" noValidate data-material-form>
      {v.id && <input type="hidden" name="id" value={v.id} />}
      <input type="hidden" name="version" value={v.version ?? 0} />
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <Field id="m-name" label="Nom" error={e.name}>
        {(a) => <input {...a} name="name" defaultValue={v.name} maxLength={120} required placeholder="Verre clair 4 mm" data-material-name />}
      </Field>
      <div className="grid-2">
        <Field id="m-kind" label="Type" error={e.kind} help={v.locked ? "Ne change plus : du stock est déjà enregistré." : undefined}>
          {(a) => (
            <select {...a} name="kind" value={kind} disabled={v.locked} data-material-kind
              onChange={(x) => { const k = x.target.value as MaterialKind; setKind(k); setUnit(KIND_UNIT[k]); }}>
              {MATERIAL_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
          )}
        </Field>
        {v.locked && <input type="hidden" name="kind" value={kind} />}
        <Field id="m-unit" label="Compté en" error={e.unit}>
          {(a) => (
            <select {...a} name="unit" value={unit} disabled={v.locked} onChange={(x) => setUnit(x.target.value as Unit)} data-material-unit>
              {UNITS.map((u) => <option key={u} value={u}>{u === "piece" ? "pièces" : UNIT_LABEL[u]}</option>)}
            </select>
          )}
        </Field>
        {v.locked && <input type="hidden" name="unit" value={unit} />}
      </div>
      {variants && (
        <Field key={kind} id="m-variant" label={kind === "glass" ? "Teinte" : kind === "frame" ? "Finition" : "Modèle"} error={e.variant}
          help="Les miroirs du configurateur prennent le matériau qui a ce type et cette variante.">
          {(a) => (
            <select {...a} name="variant" defaultValue={kind === v.kind ? v.variant : ""} data-material-variant>
              <option value="">Aucune (pas lié au configurateur)</option>
              {variants.map((x) => <option key={x.v} value={x.v}>{x.label}</option>)}
            </select>
          )}
        </Field>
      )}
      <div className="grid-2">
        <Field id="m-cost" label={`Prix d'achat par ${unit === "piece" ? "pièce" : UNIT_LABEL[unit]}, en MAD`} error={e.cost} help="Visible du gérant seulement.">
          {(a) => <input {...a} name="cost" inputMode="decimal" defaultValue={v.cost} autoComplete="off" data-material-cost />}
        </Field>
        <Field id="m-min" label="Minimum" error={e.min} help="Sous ce niveau, une alerte s'affiche.">
          {(a) => <input {...a} name="min" inputMode="decimal" defaultValue={v.min} autoComplete="off" data-material-min />}
        </Field>
      </div>
      {isNew && (
        <Field id="m-hand" label="En stock aujourd'hui" error={e.on_hand} help="Comptez ce qu'il y a sur l'étagère.">
          {(a) => <input {...a} name="on_hand" inputMode="decimal" defaultValue={v.on_hand ?? ""} autoComplete="off" data-material-hand />}
        </Field>
      )}
      <Field id="m-supplier" label="Fournisseur">
        {(a) => (
          <select {...a} name="supplier" defaultValue={v.supplier} data-material-supplier>
            <option value="">Aucun</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
      </Field>
      <Field id="m-note" label="Note" error={e.note}>
        {(a) => <textarea {...a} name="note" defaultValue={v.note} maxLength={500} rows={2} />}
      </Field>
      {!isNew && (
        <label className="check">
          <input type="checkbox" name="active" value="on" defaultChecked={v.active} data-material-active />
          <span>En usage (décochez pour archiver)</span>
        </label>
      )}
      <button className="btn" disabled={pending} data-material-save>{pending ? "Enregistrement…" : isNew ? "Ajouter le matériau" : "Enregistrer"}</button>
    </form>
  );
}
