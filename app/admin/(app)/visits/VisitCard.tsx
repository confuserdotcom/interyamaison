"use client";
import { useT } from "@/app/admin/Providers";
import { fr } from "@/lib/admin/i18n/core";
import { CalendarCheck, Camera, Check, MessageCircle, Pencil, Plus, Ruler, Store, Trash2, UserX, X } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import {
  DEFAULT_MINUTES, DURATIONS, KIND_LABEL, type Kind, type Measure, type VisitStatus, durationLabel, mmToCm, sizeLabel, visitLabel, visitPill,
} from "@/lib/visits/plan";
import { Alert } from "../../Alert";
import { shrink } from "../orders/[number]/PhotoCard";
import { ChoiceCards, choiceGridLook } from "@/components/admin/ui";
import { type VisitState, saveVisit, saveVisitPhoto, startVisitUpload, stepVisit } from "./actions";

export type Visit = {
  id: string; version: number; kind: Kind; status: VisitStatus;
  /** `2026-11-24T10:30`, in Oujda's time, and in words */
  local: string; when: string; minutes: number;
  address: string | null; city: string | null; staff_id: string | null; staff: string | null;
  note: string | null; report: string | null; measures: Measure[] | null;
  photos: { id: string; url: string | null }[];
  /** it has begun, or begins within 12 hours: it can be marked done or missed */
  due: boolean;
  /** WhatsApp with the confirmation already written, when the client has a phone */
  wa: string | null;
};

type Props = {
  requestId: string | null; clientId: string; visits: Visit[]; team: { id: string; name: string }[];
  address: string | null; city: string | null; tomorrow: string; locked: boolean;
};
type FormProps = Pick<Props, "requestId" | "clientId" | "team" | "address" | "city" | "tomorrow"> & { v?: Visit; onDone: () => void };

/** PUT a file to its one-time link, three tries: a phone at a client's flat loses signal */
async function put(url: string, body: Blob, type: string) {
  for (let i = 0; i < 3; i++) {
    if (await fetch(url, { method: "PUT", body, headers: { "content-type": type } }).then((r) => r.ok, () => false)) return true;
  }
  return false;
}

/** measure visits and showroom appointments of a request (or of a client): book, move, report */
export function VisitCard(p: Props) {
  const t = useT();
  const [adding, setAdding] = useState(false);
  const live = p.visits.filter((v) => v.status !== "cancelled");
  const shown = p.visits.filter((v) => v.status !== "cancelled" || live.length === 0);
  return (
    <section className="card stack" id="visite" aria-labelledby="h-visit" data-visits={live.length}>
      <div className="card-head">
        <h2 id="h-visit">{t("Rendez-vous")}</h2>
        {!p.locked && !adding && (
          <button type="button" className="btn btn-quiet btn-small" onClick={() => setAdding(true)} data-visit-new>
            <Plus aria-hidden="true" strokeWidth={1.75} />{t("Prendre rendez-vous")}
          </button>
        )}
      </div>
      {shown.length === 0 && !adding && (
        <p className="meta">{p.requestId ? t("Aucun rendez-vous. Pour un miroir sur mesure, passez prendre les mesures chez le client avant le devis.") : t("Aucun rendez-vous.")}</p>
      )}
      {adding && <VisitForm {...p} onDone={() => setAdding(false)} />}
      {shown.length > 0 && (
        <ul className="list visits">
          {shown.map((v) => <VisitRow key={v.id} v={v} {...p} />)}
        </ul>
      )}
    </section>
  );
}

const start: VisitState = { seq: 0 };

/** the two kinds of visit, in the order they read */
const KINDS: readonly Kind[] = ["measure", "showroom"];

/** book a visit, or change one; the agenda uses it on its own to add one from the week (CON-73) */
export function VisitForm({ requestId, clientId, team, address, city, tomorrow, v, onDone }: FormProps) {
  const t = useT();
  const [state, act, busy] = useActionState(saveVisit, start);
  const [kind, setKind] = useState<Kind>(v?.kind ?? (requestId ? "measure" : "showroom"));
  const [minutes, setMinutes] = useState(v?.minutes ?? DEFAULT_MINUTES[kind]);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => { first.current?.focus(); }, []);
  useEffect(() => { if (state.ok) onDone(); }, [state, onDone]);
  const pick = (k: Kind) => { setKind(k); if (!v) setMinutes(DEFAULT_MINUTES[k]); };
  return (
    <form action={act} className="panel stack" data-visit-form={v ? "edit" : "new"}>
      <input type="hidden" name="seq" value={state.seq} />
      {v ? <><input type="hidden" name="id" value={v.id} /><input type="hidden" name="version" value={v.version} /></>
        : <>
          <input type="hidden" name={requestId ? "request" : "client"} value={requestId ?? clientId} />
          <input type="hidden" name="kind" value={kind} />
        </>}
      {!v && requestId && (
        <fieldset className="stack-s">
          <legend>{t("Pour quoi ?")}</legend>
          <ChoiceCards name="kind-pick" value={kind} firstRef={first} onChange={(k) => pick(k as Kind)}
            className={choiceGridLook}
            choices={KINDS.map((k) => ({ value: k, label: k === "measure" ? t("Prendre les mesures chez le client") : t("Le client vient au showroom") }))}
            perInput={Object.fromEntries(KINDS.map((k) => [k, { "data-visit-pick": k }]))} />
        </fieldset>
      )}

      <div className="grid-3" ref={!v && requestId ? undefined : first}>
        <label className="field">
          <span>{t("Jour")}</span>
          <input type="date" name="day" required defaultValue={v ? v.local.slice(0, 10) : tomorrow} data-visit-day />
        </label>
        <label className="field">
          <span>{t("Heure")}</span>
          <input type="time" name="time" required step={900} defaultValue={v ? v.local.slice(11, 16) : "10:00"} data-visit-time />
        </label>
        <label className="field">
          <span>{t("Durée")}</span>
          <select name="minutes" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
            {DURATIONS.map((m) => <option key={m} value={m}>{durationLabel(m)}</option>)}
          </select>
        </label>
      </div>

      {kind === "measure" && (
        <div className="grid-2">
          <label className="field">
            <span>{t("Adresse")}</span>
            <textarea name="address" rows={2} maxLength={300} required defaultValue={v?.address ?? address ?? ""} data-visit-address />
          </label>
          <label className="field">
            <span>{t("Ville")}</span>
            <input name="city" maxLength={80} defaultValue={v?.city ?? city ?? ""} autoComplete="off" />
          </label>
        </div>
      )}

      <div className="grid-2">
        <label className="field">
          <span>{kind === "measure" ? t("Qui y va") : t("Qui reçoit le client")}</span>
          <select name="staff" defaultValue={v?.staff_id ?? ""} data-visit-staff>
            <option value="">{t("Pas encore choisi")}</option>
            {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{t("Note pour l'équipe")} <small>{t("(facultatif)")}</small></span>
          <input name="note" maxLength={500} defaultValue={v?.note ?? ""} placeholder={kind === "measure" ? t("Étage, code, à quoi faire attention") : ""} />
        </label>
      </div>

      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn" disabled={busy} data-visit-save>{busy ? t("Enregistrement…") : v ? t("Enregistrer") : t("Noter le rendez-vous")}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>{t("Fermer")}</button>
      </div>
    </form>
  );
}

type Row = { label: string; w: string; h: string; note: string };
const blank = (): Row => ({ label: "", w: "", h: "", note: "" });

function VisitRow({ v, ...p }: Props & { v: Visit }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [panel, setPanel] = useState<"done" | "missed" | "cancel" | null>(null);
  const [error, setError] = useState<string>();
  const [ok, setOk] = useState<string>();
  const [pending, run] = useTransition();
  const [busy, setBusy] = useState(false);
  const photo = useRef<HTMLInputElement>(null);
  const measure = v.kind === "measure";
  const Icon = measure ? Ruler : Store;

  const step = (to: "done" | "missed" | "cancelled", body: Parameters<typeof stepVisit>[3] = {}) =>
    run(async () => {
      setError(undefined); setOk(undefined);
      const r = await stepVisit(v.id, v.version, to, body);
      if (r.error) return setError(r.error);
      setPanel(null);
      setOk(to === "done" ? (measure ? fr("Mesures enregistrées.") : fr("Visite notée.")) : to === "missed" ? fr("Absence notée.") : fr("Rendez-vous annulé."));
    });

  async function sendPhoto(file: File) {
    setBusy(true); setError(undefined); setOk(undefined);
    try {
      const blob = await shrink(file).catch(() => null);
      if (!blob) return setError(fr("Cette image n'a pas pu être lue. Prenez la photo en JPEG ou PNG."));
      const s = await startVisitUpload(v.id);
      if (s.error || !s.url || !s.path) return setError(s.error ?? fr("La photo n'a pas été envoyée. Réessayez."));
      if (!(await put(s.url, blob, "image/jpeg"))) return setError(fr("La photo n'est pas partie : la connexion a coupé. Réessayez."));
      const r = await saveVisitPhoto(v.id, s.path);
      if (r.error) return setError(r.error);
      setOk(fr("Photo ajoutée."));
    } finally {
      setBusy(false);
      if (photo.current) photo.current.value = "";
    }
  }

  if (editing) return <li><VisitForm {...p} v={v} onDone={() => setEditing(false)} /></li>;

  const planned = v.status === "planned";
  return (
    <li className="visit" data-visit={v.status} data-visit-kind={v.kind}>
      <div className="list-main">
        <span className="who">
          <strong><Icon aria-hidden="true" strokeWidth={1.75} /> {KIND_LABEL[v.kind]}</strong>
          <span className="meta">{v.when}, {durationLabel(v.minutes)}{v.staff ? `, ${v.staff}` : ""}</span>
          {measure && v.address && <span className="meta">{v.address}{v.city ? `, ${v.city}` : ""}</span>}
          {v.note && <span className="meta">{v.note}</span>}
        </span>
        <span className={visitPill(v.status)}>{visitLabel(v.status, v.kind)}</span>
      </div>

      {v.measures && v.measures.length > 0 && (
        <table className="sizes" data-visit-measures={v.measures.length}>
          <caption className="sr-only">{t("Mesures prises sur place")}</caption>
          <thead><tr><th scope="col">{t("Où")}</th><th scope="col">{t("Largeur × hauteur")}</th></tr></thead>
          <tbody>
            {v.measures.map((m, i) => (
              <tr key={i}><th scope="row">{m.label}{m.note && <span className="meta">{m.note}</span>}</th><td>{sizeLabel(m)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {v.report && <p className="message">{v.report}</p>}

      {v.photos.length > 0 && (
        <ul className="photo-grid photo-grid-small" data-visit-photos={v.photos.length}>
          {v.photos.map((ph, i) => (
            <li key={ph.id}>
              {ph.url ? (
                <a href={ph.url} target="_blank" rel="noopener noreferrer" className="photo-frame">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived private link */}
                  <img src={ph.url} alt={t("Photo du mur {n}", { n: i + 1 })} loading="lazy" />
                </a>
              ) : <span className="photo-frame photo-missing">{t("Photo introuvable")}</span>}
            </li>
          ))}
        </ul>
      )}

      {!p.locked && v.status !== "cancelled" && (
        <div className="row">
          {planned && v.wa && (
            <a className="btn btn-quiet" href={v.wa} target="_blank" rel="noopener noreferrer" data-visit-wa>
              <MessageCircle aria-hidden="true" strokeWidth={1.75} />{t("Confirmer sur WhatsApp")}
            </a>
          )}
          {planned && v.due && panel !== "done" && (
            <button type="button" className="btn" disabled={pending} onClick={() => setPanel("done")} data-visit-done>
              <Check aria-hidden="true" strokeWidth={1.75} />{measure ? t("Mesures prises") : t("Le client est venu")}
            </button>
          )}
          {v.status === "done" && measure && panel !== "done" && (
            <button type="button" className="btn btn-quiet" onClick={() => setPanel("done")} data-visit-complete>
              <Pencil aria-hidden="true" strokeWidth={1.75} />{t("Compléter les mesures")}
            </button>
          )}
          {measure && (planned || v.status === "done") && (
            <label className={busy ? "btn btn-quiet is-busy" : "btn btn-quiet"} aria-disabled={busy || undefined} data-visit-photo>
              <Camera aria-hidden="true" strokeWidth={1.75} />{busy ? t("Envoi…") : t("Photo du mur")}
              <input ref={photo} type="file" accept="image/jpeg,image/png,image/webp,image/heic" capture="environment" className="sr-only" disabled={busy}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void sendPhoto(f); }} data-visit-photo-input />
            </label>
          )}
          {planned && v.due && panel !== "missed" && (
            <button type="button" className="btn btn-quiet" onClick={() => setPanel("missed")} data-visit-missed>
              <UserX aria-hidden="true" strokeWidth={1.75} />{measure ? t("Client absent") : t("Pas venu")}
            </button>
          )}
          {planned && (
            <button type="button" className="btn btn-quiet" onClick={() => setEditing(true)} data-visit-edit>
              <CalendarCheck aria-hidden="true" strokeWidth={1.75} />{t("Changer l'heure")}
            </button>
          )}
          {planned && panel !== "cancel" && (
            <button type="button" className="btn btn-quiet" onClick={() => setPanel("cancel")} data-visit-cancel>
              <X aria-hidden="true" strokeWidth={1.75} />{t("Annuler")}
            </button>
          )}
        </div>
      )}

      {panel === "cancel" && (
        <div className="panel stack-s" role="group" aria-label={t("Annuler le rendez-vous")}>
          <p>{t("Annuler ce rendez-vous ? Prévenez le client si ce n'est pas lui qui l'a annulé.")}</p>
          <div className="row">
            <button type="button" className="btn btn-danger" disabled={pending} onClick={() => step("cancelled")} data-visit-cancel-yes>{t("Oui, annuler")}</button>
            <button type="button" className="btn btn-quiet" onClick={() => setPanel(null)}>{t("Non")}</button>
          </div>
        </div>
      )}
      {panel === "missed" && <MissedPanel measure={measure} busy={pending} onCancel={() => setPanel(null)} onSave={(report) => step("missed", { report })} />}
      {panel === "done" && <DonePanel v={v} busy={pending} onCancel={() => setPanel(null)} onSave={(body) => step("done", body)} />}

      {error && <Alert kind="bad">{error}</Alert>}
      {ok && <Alert kind="ok">{ok}</Alert>}
    </li>
  );
}

function MissedPanel({ measure, busy, onCancel, onSave }: { measure: boolean; busy: boolean; onCancel: () => void; onSave: (report: string) => void }) {
  const t = useT();
  const [report, setReport] = useState("");
  return (
    <div className="panel stack-s" role="group" aria-label={measure ? t("Client absent") : t("Client pas venu")}>
      <label className="field">
        <span>{t("Ce qui s'est passé")} <small>{t("(facultatif)")}</small></span>
        <input value={report} onChange={(e) => setReport(e.target.value)} maxLength={2000} placeholder={t("Pas de réponse au téléphone")} data-visit-missed-note />
      </label>
      <div className="row">
        <button type="button" className="btn" disabled={busy} onClick={() => onSave(report)} data-visit-missed-yes>{t("Noter l'absence")}</button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>{t("Fermer")}</button>
      </div>
    </div>
  );
}

/** what was seen and, for a measure visit, the sizes of each wall: in centimetres, as typed on site */
function DonePanel({ v, busy, onCancel, onSave }: { v: Visit; busy: boolean; onCancel: () => void; onSave: (b: { report: string; measures?: Row[] }) => void }) {
  const t = useT();
  const measure = v.kind === "measure";
  const [report, setReport] = useState(v.report ?? "");
  const [rows, setRows] = useState<Row[]>(() =>
    v.measures?.length ? v.measures.map((m) => ({ label: m.label, w: mmToCm(m.w_mm), h: mmToCm(m.h_mm), note: m.note ?? "" })) : [blank()]);
  const set = (i: number, k: keyof Row, val: string) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: val } : r)));
  return (
    <div className="panel stack" role="group" aria-label={measure ? t("Mesures prises") : t("Visite au showroom")} data-visit-done-panel>
      {measure && (
        <fieldset className="stack-s">
          <legend>{t("Mesures, en centimètres")}</legend>
          <ol className="size-rows">
            {rows.map((r, i) => (
              <li key={i} className="size-row" data-size-row={i}>
                <label className="field">
                  <span>{t("Où")}</span>
                  <input value={r.label} onChange={(e) => set(i, "label", e.target.value)} maxLength={80} placeholder={t("Entrée")} autoComplete="off" data-size-label />
                </label>
                <label className="field">
                  <span>{t("Largeur")}</span>
                  <input value={r.w} onChange={(e) => set(i, "w", e.target.value)} inputMode="decimal" maxLength={7} placeholder="80" data-size-w />
                </label>
                <label className="field">
                  <span>{t("Hauteur")}</span>
                  <input value={r.h} onChange={(e) => set(i, "h", e.target.value)} inputMode="decimal" maxLength={7} placeholder="120" data-size-h />
                </label>
                <label className="field size-note">
                  <span>{t("Remarque")} <small>{t("(facultatif)")}</small></span>
                  <input value={r.note} onChange={(e) => set(i, "note", e.target.value)} maxLength={200} placeholder={t("Prise à gauche")} />
                </label>
                {rows.length > 1 && (
                  <button type="button" className="btn btn-quiet btn-small size-del" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} aria-label={t("Retirer la mesure {n}", { n: i + 1 })}
>
                    <Trash2 aria-hidden="true" strokeWidth={1.75} />
                  </button>
                )}
              </li>
            ))}
          </ol>
          {rows.length < 20 && (
            <button type="button" className="btn btn-quiet btn-small" onClick={() => setRows((rs) => [...rs, blank()])} data-size-add>
              <Plus aria-hidden="true" strokeWidth={1.75} />{t("Un autre mur")}
            </button>
          )}
        </fieldset>
      )}
      <label className="field">
        <span>{measure ? t("Ce qu'il faut savoir pour le devis") : t("Ce que le client a regardé")} <small>{t("(facultatif)")}</small></span>
        <textarea value={report} onChange={(e) => setReport(e.target.value)} rows={3} maxLength={2000}
          placeholder={measure ? t("Mur en placo, prise électrique à gauche, accès par l'escalier") : t("Le rond doré 80 cm, veut un devis")} data-visit-report />
      </label>
      <div className="row">
        <button type="button" className="btn" disabled={busy} onClick={() => onSave(measure ? { report, measures: rows } : { report })} data-visit-done-yes>
          <Check aria-hidden="true" strokeWidth={1.75} />{t("Enregistrer")}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>{t("Fermer")}</button>
      </div>
    </div>
  );
}
