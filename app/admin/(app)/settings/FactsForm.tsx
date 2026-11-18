"use client";
import { Plus, Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import type { FactsValues } from "@/lib/admin/factsForm";
import { DAYS, type Day, type Range, type Week, describeWeek, validWeek } from "@/lib/admin/week";
import { Alert } from "../../Alert";
import { Field } from "../../Field";
import { type FactsState, saveFacts } from "./actions";

const LABEL: Record<Day, string> = { sat: "Samedi", sun: "Dimanche", mon: "Lundi", tue: "Mardi", wed: "Mercredi", thu: "Jeudi", fri: "Vendredi" };

export function FactsForm({ initial, version, last }: { initial: FactsValues; version: number; last: string | null }) {
  const [state, action, pending] = useActionState<FactsState, FormData>(saveFacts, { seq: 0 });
  const values = state.values ?? initial;
  // keyed by the answer number: React empties a form after its action, so it is rebuilt from `values`
  return <Fields key={state.seq} values={values} version={state.version ?? version} state={state} action={action} pending={pending} last={last} />;
}

function Fields({ values: v, version, state, action, pending, last }: {
  values: FactsValues; version: number; state: FactsState; action: (f: FormData) => void; pending: boolean; last: string | null;
}) {
  const [week, setWeek] = useState<Week>(() => {
    try { const w = JSON.parse(v.week); return validWeek(w) ? w : emptyWeek(); } catch { return emptyWeek(); }
  });
  const e = state.errors ?? {};
  const setRange = (d: Day, i: number, j: 0 | 1, val: string) =>
    setWeek((w) => ({ ...w, [d]: w[d].map((r, k) => (k === i ? ((j === 0 ? [val, r[1]] : [r[0], val]) as Range) : r)) }));
  const addRange = (d: Day) =>
    setWeek((w) => {
      const lastRange = w[d][w[d].length - 1];
      const next: Range = lastRange ? [lastRange[1] < "16:00" ? "16:00" : lastRange[1], "20:00"] : ["10:30", "13:00"];
      return { ...w, [d]: [...w[d], next] };
    });
  const preview = validWeek(week) ? describeWeek(week, "fr") : null;

  return (
    <form action={action} className="stack" noValidate>
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="week" value={JSON.stringify(week)} />

      <section className="card stack" aria-labelledby="f-contact">
        <h2 id="f-contact">Contact</h2>
        <Field id="f-name" label="Nom de l'atelier" error={e.name}>{(a) => <input {...a} name="name" defaultValue={v.name} autoComplete="organization" maxLength={160} />}</Field>
        <Field id="f-email" label="E-mail" help="Les demandes du site et les réponses aux clients partent de là." error={e.email}>
          {(a) => <input {...a} name="email" type="email" inputMode="email" autoCapitalize="none" spellCheck={false} defaultValue={v.email} />}
        </Field>
        <div className="grid-2">
          <Field id="f-wa" label="WhatsApp" help="Le numéro des boutons WhatsApp du site." error={e.whatsapp}>
            {(a) => <input {...a} name="whatsapp" type="tel" inputMode="tel" autoComplete="tel" defaultValue={v.whatsapp} />}
          </Field>
          <Field id="f-phones" label="Téléphones" help="Un numéro par ligne, quatre au plus." error={e.phones}>
            {(a) => <textarea {...a} name="phones" inputMode="tel" rows={2} defaultValue={v.phones} />}
          </Field>
        </div>
      </section>

      <section className="card stack" aria-labelledby="f-place">
        <h2 id="f-place">Adresse du showroom</h2>
        <div className="grid-2">
          <Field id="f-street" label="Rue et quartier" help="Sans numéro de maison." error={e.street}>
            {(a) => <input {...a} name="street" autoComplete="address-line1" defaultValue={v.street} maxLength={160} />}
          </Field>
          <Field id="f-city" label="Ville" error={e.city}>{(a) => <input {...a} name="city" autoComplete="address-level2" defaultValue={v.city} maxLength={160} />}</Field>
        </div>
      </section>

      <section className="card stack" aria-labelledby="f-hours">
        <div className="stack-s">
          <h2 id="f-hours">Horaires du showroom</h2>
          <p className="help">Une ou deux plages par jour. Un jour sans plage est fermé.</p>
        </div>
        <div className="week" role="group" aria-labelledby="f-hours" aria-describedby={e.week ? "f-week-err" : undefined}>
          {DAYS.map((d) => (
            <div key={d} className="day" data-day={d}>
              <div className="day-head">
                <strong>{LABEL[d]}</strong>
                {week[d].length === 0 && <span className="pill">Fermé</span>}
              </div>
              <div className="ranges">
                {week[d].map((r, i) => (
                  <div key={i} className="range">
                    <input aria-label={`${LABEL[d]}, plage ${i + 1}, ouverture`} type="time" step={900} value={r[0]} onChange={(ev) => setRange(d, i, 0, ev.target.value)} />
                    <span className="to" aria-hidden="true">à</span>
                    <input aria-label={`${LABEL[d]}, plage ${i + 1}, fermeture`} type="time" step={900} value={r[1]} onChange={(ev) => setRange(d, i, 1, ev.target.value)} />
                    <button type="button" className="icon-btn" aria-label={`Retirer la plage ${i + 1} du ${LABEL[d].toLowerCase()}`}
                      onClick={() => setWeek((w) => ({ ...w, [d]: w[d].filter((_, k) => k !== i) }))}>
                      <Trash2 aria-hidden="true" strokeWidth={1.75} />
                    </button>
                  </div>
                ))}
                {week[d].length < 3 && (
                  <div>
                    <button type="button" className="btn btn-quiet btn-small" data-add-range={d} onClick={() => addRange(d)}>
                      <Plus aria-hidden="true" strokeWidth={1.75} />
                      {week[d].length ? "Ajouter une plage" : "Ouvrir ce jour"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        {e.week && <p className="field-error" id="f-week-err">{e.week}</p>}
        <div className="stack-s" aria-live="polite">
          <p className="label">Ce que le site affichera</p>
          {preview ? (
            <ul className="preview" data-preview>{preview.map((l) => <li key={l}>{l}</li>)}</ul>
          ) : (
            <p className="field-error">Une plage ferme avant d&apos;ouvrir ou en chevauche une autre.</p>
          )}
        </div>
      </section>

      <details className="card">
        <summary>Carte et réseaux sociaux</summary>
        <div className="stack details-body">
          <Field id="f-maps" label="Lien Google Maps" error={e.maps_url}>{(a) => <input {...a} name="maps_url" type="url" inputMode="url" defaultValue={v.maps_url} />}</Field>
          <div className="grid-2">
            <Field id="f-lat" label="Latitude" error={e.lat}>{(a) => <input {...a} name="lat" inputMode="decimal" defaultValue={v.lat} />}</Field>
            <Field id="f-lng" label="Longitude" error={e.lng}>{(a) => <input {...a} name="lng" inputMode="decimal" defaultValue={v.lng} />}</Field>
          </div>
          <Field id="f-plus" label="Plus code" help="Le code Google du lieu, par exemple 8C6WM3J8+3CM." error={e.plus_code}>
            {(a) => <input {...a} name="plus_code" autoCapitalize="characters" defaultValue={v.plus_code} />}
          </Field>
          <Field id="f-fb" label="Facebook" error={e.facebook}>{(a) => <input {...a} name="facebook" type="url" inputMode="url" defaultValue={v.facebook} />}</Field>
          <Field id="f-ig" label="Instagram" error={e.instagram}>{(a) => <input {...a} name="instagram" type="url" inputMode="url" defaultValue={v.instagram} />}</Field>
          <Field id="f-tt" label="TikTok" error={e.tiktok}>{(a) => <input {...a} name="tiktok" type="url" inputMode="url" defaultValue={v.tiktok} />}</Field>
        </div>
      </details>

      <div className="savebar">
        {state.error ? <Alert kind="bad">{state.error}</Alert>
          : state.ok ? <Alert kind="ok">{state.ok}</Alert>
          : <p className="meta" role="status">{last ?? "Les changements apparaissent sur le site dès l'enregistrement."}</p>}
        <button className="btn" data-save disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer les changements"}</button>
      </div>
    </form>
  );
}

function emptyWeek(): Week {
  return { sat: [], sun: [], mon: [], tue: [], wed: [], thu: [], fri: [] };
}
