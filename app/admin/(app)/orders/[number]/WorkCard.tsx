"use client";
import { fr } from "@/lib/admin/i18n/core";
import { useT } from "@/app/admin/Providers";
import { Check, Settings2 } from "lucide-react";
import { useActionState, useEffect, useOptimistic, useState, useTransition } from "react";
import { STEPS, STEP_LABEL, type Step, progress } from "@/lib/production/steps";
import { Alert } from "../../../Alert";
import { type StepsState, setItemSteps, tickStep } from "../workActions";

export type WorkItem = {
  id: string; label: string; qty: number;
  /** the size and finish, for who cannot open the order (the artisan's list) */
  detail?: string | null;
  steps: { id: string; step: Step; done_at: string | null; who: string | null; when: string | null }[];
};

/** the workshop's checklist: one tap per step, per mirror */
export function WorkCard({ number, items, locked }: { number: string; items: WorkItem[]; locked: boolean }) {
  const t = useT();
  const [error, setError] = useState<string>();
  const all = items.flatMap((i) => i.steps);
  const p = progress(all);
  return (
    <section className="card stack" aria-labelledby="h-work" data-work={`${p.done}/${p.total}`}>
      <div className="card-head">
        <h2 id="h-work">{t("Fabrication")}</h2>
        <span className="meta">{p.total ? t("{done} sur {total}", { done: p.done, total: p.total }) : ""}</span>
      </div>
      {p.total > 0 && <progress className="work-bar" max={p.total} value={p.done} aria-label={t("{done} étapes faites sur {total}", { done: p.done, total: p.total })}
 />}
      {error && <Alert kind="bad">{error}</Alert>}
      {items.length === 0 && <p className="meta">{t("Aucun miroir dans cette commande : rien à fabriquer.")}</p>}
      {items.map((i) => <WorkItemRow key={i.id} number={number} item={i} locked={locked} onError={setError} />)}
    </section>
  );
}

/** one mirror and its steps; `choose`: may also change which steps it goes through (sales.write in the database) */
export function WorkItemRow({ number, item, locked, onError, choose = true }: { number: string; item: WorkItem; locked: boolean; onError: (e?: string) => void; choose?: boolean }) {
  const t = useT();
  const [steps, setOptimistic] = useOptimistic(item.steps, (cur, { id, done }: { id: string; done: boolean }) =>
    cur.map((s) => (s.id === id ? { ...s, done_at: done ? new Date().toISOString() : null, who: done ? "Vous" : null, when: done ? fr("à l'instant") : null } : s)));
  const [, run] = useTransition();
  const [edit, setEdit] = useState(false);
  const tap = (id: string, done: boolean) => run(async () => {
    setOptimistic({ id, done });
    const r = await tickStep(id, done);
    onError(r.error);
  });
  return (
    <div className="work-item" data-work-item={item.label}>
      <div className="card-head">
        <h3>{item.label}{item.qty > 1 ? ` × ${item.qty}` : ""}</h3>
        {!locked && choose && (
          <button type="button" className="btn btn-quiet btn-small" aria-expanded={edit} onClick={() => setEdit(!edit)} data-work-edit>
            <Settings2 aria-hidden="true" strokeWidth={1.75} />{t("Étapes")}
          </button>
        )}
      </div>
      {item.detail && <p className="meta">{item.detail}</p>}
      <ul className="work-steps">
        {steps.map((s) => (
          <li key={s.id}>
            <button type="button" className="work-step" aria-pressed={!!s.done_at} disabled={locked} data-step={s.step} data-done={s.done_at ? "1" : "0"}
              onClick={() => tap(s.id, !s.done_at)}>
              <span className="work-tick" aria-hidden="true">{s.done_at && <Check strokeWidth={2.5} />}</span>
              <span className="work-name">{t(STEP_LABEL[s.step])}</span>
              {s.done_at && <span className="meta">{s.who}{s.when ? `, ${s.when}` : ""}</span>}
            </button>
          </li>
        ))}
      </ul>
      {edit && <StepsForm number={number} item={item} onDone={() => setEdit(false)} />}
    </div>
  );
}

const start: StepsState = { seq: 0 };

function StepsForm({ number, item, onDone }: { number: string; item: WorkItem; onDone: () => void }) {
  const t = useT();
  const [state, act, busy] = useActionState(setItemSteps, start);
  useEffect(() => { if (state.ok) onDone(); }, [state, onDone]);
  const have = new Set(item.steps.map((s) => s.step));
  const done = new Set(item.steps.filter((s) => s.done_at).map((s) => s.step));
  return (
    <form action={act} className="panel stack" data-steps-form>
      <input type="hidden" name="seq" value={state.seq} />
      <input type="hidden" name="item" value={item.id} />
      <input type="hidden" name="number" value={number} />
      <fieldset className="checks">
        <legend>{t("Étapes de ce miroir")}</legend>
        {STEPS.map((s) => (
          <label key={s} className="check">
            <input type="checkbox" name="steps" value={s} defaultChecked={have.has(s)} disabled={done.has(s)} />
            {/* a done step stays: send it along, since a disabled box is not sent */}
            {done.has(s) && <input type="hidden" name="steps" value={s} />}
            <span>{t(STEP_LABEL[s])}{done.has(s) ? t(" (faite)") : ""}</span>
          </label>
        ))}
      </fieldset>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn" disabled={busy}>{t("Enregistrer")}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>{t("Fermer")}</button>
      </div>
    </form>
  );
}
