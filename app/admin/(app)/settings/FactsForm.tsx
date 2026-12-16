"use client";
import { useT } from "@/app/admin/Providers";
import { fr } from "@/lib/admin/i18n/core";
import { ChevronRight, Plus, Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { FormSection, SaveBar, cardLook, dangerLook, fieldLook, metaLook, primaryLook, quietLook } from "@/components/admin/ui";
import type { FactsValues } from "@/lib/admin/factsForm";
import { coordsFromMapsUrl } from "@/lib/admin/mapsCoords";
import { DAYS, type Day, type Range, type Week, describeWeek, validWeek } from "@/lib/admin/week";
import { Alert } from "../../Alert";
import { Field } from "../../Field";
import { type FactsState, saveFacts } from "./actions";

const fmt = (n: string) => Number(n.replace(",", ".")).toLocaleString("fr-FR", { maximumFractionDigits: 5 });

const LABEL: Record<Day, string> = { sat: fr("Samedi"), sun: fr("Dimanche"), mon: fr("Lundi"), tue: fr("Mardi"), wed: fr("Mercredi"), thu: fr("Jeudi"), fri: fr("Vendredi") };

export function FactsForm({ initial, version, last }: { initial: FactsValues; version: number; last: string | null }) {
  const [state, action, pending] = useActionState<FactsState, FormData>(saveFacts, { seq: 0 });
  const values = state.values ?? initial;
  // keyed by the answer number: React empties a form after its action, so it is rebuilt from `values`
  return <Fields key={state.seq} values={values} version={state.version ?? version} state={state} action={action} pending={pending} last={last} />;
}

function Fields({ values: v, version, state, action, pending, last }: {
  values: FactsValues; version: number; state: FactsState; action: (f: FormData) => void; pending: boolean; last: string | null;
}) {
  const t = useT();
  const [week, setWeek] = useState<Week>(() => {
    try { const w = JSON.parse(v.week); return validWeek(w) ? w : emptyWeek(); } catch { return emptyWeek(); }
  });
  const e = state.errors ?? {};
  const [lat, setLat] = useState(v.lat);
  const [lng, setLng] = useState(v.lng);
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
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="week" value={JSON.stringify(week)} />

      <FormSection title={t("Contact")}>
        <Field id="f-name" label={t("Nom de l'atelier")} error={e.name}>
          {(a) => <input {...a} name="name" defaultValue={v.name} autoComplete="organization" maxLength={160} className={fieldLook} />}
        </Field>
        <Field id="f-email" label="E-mail" help={t("Les demandes du site et les réponses aux clients partent de là.")} error={e.email}>
          {(a) => <input {...a} name="email" type="email" inputMode="email" autoCapitalize="none" spellCheck={false} defaultValue={v.email} className={fieldLook} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="f-wa" label="WhatsApp" help={t("Le numéro des boutons WhatsApp du site.")} error={e.whatsapp}>
            {(a) => <input {...a} name="whatsapp" type="tel" inputMode="tel" autoComplete="tel" defaultValue={v.whatsapp} className={fieldLook} />}
          </Field>
          <Field id="f-phones" label={t("Téléphones")} help={t("Un numéro par ligne, quatre au plus.")} error={e.phones}>
            {(a) => <textarea {...a} name="phones" inputMode="tel" rows={2} defaultValue={v.phones} className={`${fieldLook} min-h-[88px] py-2`} />}
          </Field>
        </div>
      </FormSection>

      <FormSection title={t("Adresse du showroom")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="f-street" label={t("Rue et quartier")} help={t("Sans numéro de maison.")} error={e.street}>
            {(a) => <input {...a} name="street" autoComplete="address-line1" defaultValue={v.street} maxLength={160} className={fieldLook} />}
          </Field>
          <Field id="f-city" label={t("Ville")} error={e.city}>
            {(a) => <input {...a} name="city" autoComplete="address-level2" defaultValue={v.city} maxLength={160} className={fieldLook} />}
          </Field>
        </div>
      </FormSection>

      <FormSection title={t("Horaires du showroom")} hint={t("Une ou deux plages par jour. Un jour sans plage est fermé.")}>
        <div
          className="divide-y divide-[var(--color-border)] rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-surface)]"
          role="group"
          aria-label={t("Horaires du showroom")}
          aria-describedby={e.week ? "f-week-err" : undefined}
        >
          {DAYS.map((d) => (
            <div key={d} className="grid gap-2.5 p-3.5 sm:grid-cols-[140px_1fr] sm:items-start" data-day={d}>
              <div className="flex min-h-9 items-center justify-between gap-2">
                <strong className="font-semibold text-[var(--color-text-primary)]">{t(LABEL[d])}</strong>
                {week[d].length === 0 && <Badge variant="neutral" label={t("Fermé")} />}
              </div>
              <div className="flex flex-col gap-2">
                {week[d].map((r, i) => (
                  <div key={i} className="range grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[140px_auto_140px_auto]">
                    <input
                      aria-label={t("{day}, plage {n}, ouverture", { day: t(LABEL[d]), n: i + 1 })}
                      type="time"
                      step={900}
                      value={r[0]}
                      onChange={(ev) => setRange(d, i, 0, ev.target.value)}
                      className={fieldLook}
                    />
                    <span className={metaLook} aria-hidden="true">{t.lang === "en" ? "to" : "à"}</span>
                    <input
                      aria-label={t("{day}, plage {n}, fermeture", { day: t(LABEL[d]), n: i + 1 })}
                      type="time"
                      step={900}
                      value={r[1]}
                      onChange={(ev) => setRange(d, i, 1, ev.target.value)}
                      className={fieldLook}
                    />
                    <button
                      type="button"
                      className={`${dangerLook} min-w-11 px-0 md:min-w-9`}
                      aria-label={t("Retirer la plage {n} du {day}", { n: i + 1, day: t.lang === "fr" ? t(LABEL[d]).toLowerCase() : t(LABEL[d]) })}
                      onClick={() => setWeek((w) => ({ ...w, [d]: w[d].filter((_, k) => k !== i) }))}
                    >
                      <Trash2 aria-hidden="true" strokeWidth={1.75} size={16} />
                    </button>
                  </div>
                ))}
                {week[d].length < 3 && (
                  <div>
                    <button type="button" className={quietLook} data-add-range={d} onClick={() => addRange(d)}>
                      <Plus aria-hidden="true" strokeWidth={1.75} size={16} />
                      {week[d].length ? t("Ajouter une plage") : t("Ouvrir ce jour")}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        {e.week && <p className="field-error text-sm text-[var(--color-text-error)]" id="f-week-err">{e.week}</p>}
        <div className="flex flex-col gap-1.5" aria-live="polite">
          <p className="text-sm font-medium text-[var(--color-text-primary)]">{t("Ce que le site affichera")}</p>
          {preview ? (
            <ul className="m-0 flex list-none flex-col gap-0.5 rounded-[var(--radius-element)] bg-[var(--color-background-muted)] px-3.5 py-3 text-sm text-[var(--color-text-secondary)]" data-preview>
              {preview.map((l) => <li key={l}>{l}</li>)}
            </ul>
          ) : (
            <p className="field-error text-sm text-[var(--color-text-error)]">{t("Une plage ferme avant d'ouvrir ou en chevauche une autre.")}</p>
          )}
        </div>
      </FormSection>

      <details className={`group ${cardLook}`}>
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-[var(--color-text-primary)] marker:content-none md:min-h-9"><ChevronRight aria-hidden="true" size={16} className="shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none" />{t("Carte et réseaux sociaux")}</summary>
        <div className="flex flex-col gap-4 pt-2">
          <Field id="f-maps" label={t("Lien Google Maps")} help={t("Ouvrez l'atelier dans Google Maps sur un ordinateur et copiez l'adresse de la page : le point sur la carte en est tiré.")} error={e.maps_url}>
            {(a) => <input {...a} name="maps_url" type="url" inputMode="url" defaultValue={v.maps_url} className={fieldLook} data-maps-url
              onChange={(ev) => { const c = coordsFromMapsUrl(ev.target.value); if (c) { setLat(String(c.lat)); setLng(String(c.lng)); } }} />}
          </Field>
          <p className={metaLook} data-spot>{lat && lng ? t("Point sur la carte : {lat}, {lng}.", { lat: fmt(lat), lng: fmt(lng) }) : t("Pas encore de point sur la carte : collez le lien long, pas un lien maps.app.goo.gl.")}</p>
          <details className="group/adv">
            <summary className={`${metaLook} flex min-h-11 cursor-pointer items-center gap-2 marker:content-none md:min-h-9`}><ChevronRight aria-hidden="true" size={16} className="shrink-0 transition-transform group-open/adv:rotate-90 motion-reduce:transition-none" />{t("Avancé : coordonnées et Plus code")}</summary>
            <div className="flex flex-col gap-4 pt-2">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="f-lat" label={t("Latitude")} help={t("Remplie par le lien Google Maps.")} error={e.lat}>
                  {(a) => <input {...a} name="lat" inputMode="decimal" value={lat} onChange={(ev) => setLat(ev.target.value)} className={fieldLook} />}
                </Field>
                <Field id="f-lng" label={t("Longitude")} help={t("Remplie par le lien Google Maps.")} error={e.lng}>
                  {(a) => <input {...a} name="lng" inputMode="decimal" value={lng} onChange={(ev) => setLng(ev.target.value)} className={fieldLook} />}
                </Field>
              </div>
              <Field id="f-plus" label={t("Plus code")} help={t("Facultatif. Le code Google du lieu, affiché sous l'adresse dans Google Maps, par exemple 8C6WM3J8+3CM.")} error={e.plus_code}>
                {(a) => <input {...a} name="plus_code" autoCapitalize="characters" defaultValue={v.plus_code} className={fieldLook} />}
              </Field>
            </div>
          </details>
          <Field id="f-fb" label="Facebook" error={e.facebook}>
            {(a) => <input {...a} name="facebook" type="url" inputMode="url" defaultValue={v.facebook} className={fieldLook} />}
          </Field>
          <Field id="f-ig" label="Instagram" error={e.instagram}>
            {(a) => <input {...a} name="instagram" type="url" inputMode="url" defaultValue={v.instagram} className={fieldLook} />}
          </Field>
          <Field id="f-tt" label={t("TikTok")} error={e.tiktok}>
            {(a) => <input {...a} name="tiktok" type="url" inputMode="url" defaultValue={v.tiktok} className={fieldLook} />}
          </Field>
        </div>
      </details>

      <SaveBar>
        {state.error ? <Alert kind="bad" className="sm:mr-auto">{state.error}</Alert>
          : state.ok ? <Alert kind="ok" className="sm:mr-auto">{state.ok}</Alert>
          : <p className={`${metaLook} sm:mr-auto`} role="status">{last ?? t("Les changements apparaissent sur le site dès l'enregistrement.")}</p>}
        <button className={`${primaryLook} max-sm:w-full`} data-save disabled={pending}>{pending ? t("Enregistrement…") : t("Enregistrer les changements")}</button>
      </SaveBar>
    </form>
  );
}

function emptyWeek(): Week {
  return { sat: [], sun: [], mon: [], tue: [], wed: [], thu: [], fri: [] };
}
