"use client";
import { Camera, Check, FileText, PackageCheck, Pencil, Plus, Truck, X } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { checkLook, fieldLook, legendLook, metaLook, primaryLook, quietLook } from "@/components/admin/ui";
import { cn } from "@/lib/admin/cn";
import { formatDay } from "@/lib/admin/time";
import {
  COURIERS, MODE_LABEL, SLOTS, SLOT_LABEL, type DeliveryStatus, type Mode, type Slot, deliveryLabel, deliveryPill,
} from "@/lib/deliveries/plan";
import { formatMAD, toInput } from "@/lib/money";
import { Alert } from "../../../Alert";
import { type DeliveryState, moveDelivery, saveDelivery, saveDeliveryPhoto, startUpload } from "../../deliveries/actions";
import { Field, choiceCardLook, pairLook } from "../../deliveries/fields";
import { shrink } from "./PhotoCard";

export type Delivery = {
  id: string; version: number; mode: Mode; status: DeliveryStatus;
  planned_on: string | null; slot: Slot | null; address: string | null; city: string | null;
  driver_id: string | null; driver: string | null; install: boolean;
  courier: string | null; tracking: string | null; tracking_url: string | null; fee_c: number; cod_c: number;
  note: string | null; out_at: string | null; delivered_at: string | null; signed_by: string | null;
  signature: string | null; items: string[];
};
export type Mirror = { id: string; label: string; qty: number };

type Props = {
  orderId: string; number: string; deliveries: Delivery[]; mirrors: Mirror[]; team: { id: string; name: string }[];
  city: string | null; left: number; today: string; locked: boolean;
};

/** PUT a file to its one-time link, three tries: a phone on the road loses signal */
async function put(url: string, body: Blob, type: string) {
  for (let i = 0; i < 3; i++) {
    if (await fetch(url, { method: "PUT", body, headers: { "content-type": type } }).then((r) => r.ok, () => false)) return true;
  }
  return false;
}

/** the order's deliveries: plan one, send it on its way, mark it delivered with the client's signature */
export function DeliveryCard(p: Props) {
  const live = p.deliveries.filter((d) => d.status !== "cancelled");
  // mirrors still waiting for a delivery
  const taken = new Set(live.flatMap((d) => d.items));
  const free = p.mirrors.filter((m) => !taken.has(m.id));
  const canPlan = !p.locked && (free.length > 0 || (p.mirrors.length === 0 && live.length === 0));
  const [adding, setAdding] = useState(false);
  const shown = p.deliveries.filter((d) => d.status !== "cancelled" || live.length === 0);

  return (
    <section className="card stack" id="livraison" aria-labelledby="h-delivery" data-deliveries={live.length}>
      <div className="card-head">
        <h2 id="h-delivery">Livraison</h2>
        {canPlan && !adding && (
          <button type="button" className="btn btn-quiet btn-small" onClick={() => setAdding(true)} data-delivery-new>
            <Plus aria-hidden="true" strokeWidth={1.75} />Prévoir
          </button>
        )}
      </div>
      {shown.length === 0 && !adding && (
        <p className="meta">{p.locked ? "Aucune livraison." : "Pas encore de livraison prévue. Notre camionnette à Oujda et autour, un coursier ailleurs."}</p>
      )}
      {adding && (
        <DeliveryForm {...p} mirrors={free} onDone={() => setAdding(false)} />
      )}
      {shown.length > 0 && (
        <ul className="list deliveries">
          {shown.map((d) => <DeliveryRow key={d.id} d={d} {...p} />)}
        </ul>
      )}
    </section>
  );
}

const start: DeliveryState = { seq: 0 };

function DeliveryForm({ orderId, number, team, city, left, mirrors, d, onDone }: Props & { d?: Delivery; onDone: () => void }) {
  const [state, act, busy] = useActionState(saveDelivery, start);
  const [mode, setMode] = useState<Mode>(d?.mode ?? ((city ?? "Oujda").toLowerCase().includes("oujda") ? "van" : "courier"));
  const first = useRef<HTMLFieldSetElement>(null);
  useEffect(() => { first.current?.querySelector("input")?.focus(); }, []);
  useEffect(() => { if (state.ok) onDone(); }, [state, onDone]);
  const out = d?.status === "out";
  const pickItems = !d && mirrors.length > 1;
  // CON-135: one grid. Label above, every field the same height (fieldLook), pairs side by side
  // from sm up with their tops aligned, one gap (gap-5) between rows, one column on a phone.
  return (
    <form action={act} className="flex flex-col gap-5 rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] p-4" data-delivery-form={d ? "edit" : "new"}>
      <input type="hidden" name="seq" value={state.seq} />
      <input type="hidden" name="number" value={number} />
      {d ? <>
        <input type="hidden" name="id" value={d.id} /><input type="hidden" name="version" value={d.version} />
        {/* a change keeps the same mirrors; none at all would pick up every free one */}
        {d.items.map((i) => <input key={i} type="hidden" name="items" value={i} />)}
      </>
        : <input type="hidden" name="order" value={orderId} />}
      <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0" ref={first} disabled={out}>
        <legend className={legendLook}>Comment ?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(["van", "courier"] as Mode[]).map((m) => (
            <label key={m} className={choiceCardLook}>
              <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} />
              <span>{MODE_LABEL[m]}</span>
            </label>
          ))}
        </div>
        {out && <input type="hidden" name="mode" value={mode} />}
      </fieldset>

      <div className={pairLook}>
        <Field label={mode === "van" ? "Jour" : "Remis au coursier le"} optional>
          {(a) => <input {...a} type="date" name="planned_on" defaultValue={d?.planned_on ?? ""} className={fieldLook} />}
        </Field>
        {mode === "van" ? (
          <Field label="Moment">
            {(a) => (
              <select {...a} name="slot" defaultValue={d?.slot ?? ""} className={fieldLook}>
                <option value="">Pas encore fixé</option>
                {SLOTS.map((s) => <option key={s} value={s}>{SLOT_LABEL[s]}</option>)}
              </select>
            )}
          </Field>
        ) : (
          <Field label="Coursier">
            {(a) => <>
              <input {...a} name="courier" list="couriers" placeholder={`${COURIERS.slice(0, 2).join(", ")}…`} defaultValue={d?.courier ?? ""} maxLength={60} required autoComplete="off" className={fieldLook} />
              <datalist id="couriers">{COURIERS.map((c) => <option key={c} value={c} />)}</datalist>
            </>}
          </Field>
        )}
      </div>

      {mode === "van" ? (
        <div className="flex flex-col gap-2">
          <div className={pairLook}>
            <Field label="Qui part livrer">
              {(a) => (
                <select {...a} name="driver_id" defaultValue={d?.driver_id ?? ""} className={fieldLook}>
                  <option value="">Pas encore choisi</option>
                  {team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              )}
            </Field>
          </div>
          {/* its own row, the box beside its words: it used to wrap under the select */}
          <label className={cn(checkLook, "-mx-2 self-start")}>
            <input type="checkbox" name="install" defaultChecked={d?.install ?? false} />
            <span>Avec la pose au mur</span>
          </label>
        </div>
      ) : (
        <>
          <div className={pairLook}>
            <Field label="Numéro de suivi" optional>
              {(a) => <input {...a} name="tracking" defaultValue={d?.tracking ?? ""} maxLength={60} autoComplete="off" className={fieldLook} />}
            </Field>
            <Field label="Lien de suivi" optional>
              {(a) => <input {...a} name="tracking_url" type="url" inputMode="url" placeholder="https://" defaultValue={d?.tracking_url ?? ""} maxLength={400} className={fieldLook} />}
            </Field>
          </div>
          <div className={pairLook}>
            <Field label="À encaisser (MAD)" hint={<>Reste à payer : {formatMAD(Math.max(0, left))}. Mettez 0 si le client a tout payé.</>}>
              {(a) => <input {...a} name="cod" inputMode="decimal" defaultValue={toInput(d ? d.cod_c : Math.max(0, left))} className={fieldLook} />}
            </Field>
            <Field label="Prix du coursier (MAD)" optional>
              {(a) => <input {...a} name="fee" inputMode="decimal" defaultValue={d && d.fee_c ? toInput(d.fee_c) : ""} className={fieldLook} />}
            </Field>
          </div>
        </>
      )}

      <div className={pairLook}>
        <Field label="Adresse">
          {(a) => <input {...a} name="address" maxLength={300} defaultValue={d?.address ?? ""} autoComplete="off" className={fieldLook} />}
        </Field>
        <Field label="Ville">
          {(a) => <input {...a} name="city" maxLength={80} defaultValue={d?.city ?? city ?? ""} autoComplete="off" className={fieldLook} />}
        </Field>
      </div>

      {pickItems && (
        <fieldset className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
          <legend className={legendLook}>Miroirs dans cette livraison</legend>
          <div className="-mx-2 grid sm:grid-cols-2">
            {mirrors.map((m) => (
              <label key={m.id} className={checkLook}>
                <input type="checkbox" name="items" value={m.id} defaultChecked data-item={m.label} />
                <span>{m.label}{m.qty > 1 ? ` × ${m.qty}` : ""}</span>
              </label>
            ))}
          </div>
          <p className={metaLook}>Décochez un miroir pour le livrer une autre fois.</p>
        </fieldset>
      )}

      <Field label="Note pour l'équipe" optional>
        {(a) => <input {...a} name="note" maxLength={500} defaultValue={d?.note ?? ""} className={fieldLook} />}
      </Field>

      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={quietLook} onClick={onDone}>Fermer</button>
        <button className={primaryLook} disabled={busy} data-delivery-save>{busy ? "Enregistrement…" : d ? "Enregistrer" : "Prévoir la livraison"}</button>
      </div>
    </form>
  );
}

function DeliveryRow({ d, ...p }: Props & { d: Delivery }) {
  const [editing, setEditing] = useState(false);
  const [signing, setSigning] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string>();
  const [ok, setOk] = useState<string>();
  const [pending, run] = useTransition();
  const [busy, setBusy] = useState(false);
  const photo = useRef<HTMLInputElement>(null);
  const open = d.status === "planned" || d.status === "out";
  const van = d.mode === "van";
  const items = p.mirrors.filter((m) => d.items.includes(m.id));

  const move = (to: "out" | "delivered" | "cancelled", sign?: { by: string; path: string } | null) =>
    run(async () => {
      setError(undefined); setOk(undefined);
      const r = await moveDelivery(d.id, to, sign);
      if (r.error) return setError(r.error);
      setSigning(false); setCancelling(false);
      setOk(to === "out" ? (van ? "En route : le client est prévenu." : "Remis au coursier : le client est prévenu.") : to === "delivered" ? "Livraison notée." : "Livraison annulée.");
    });

  async function sendPhoto(file: File) {
    setBusy(true); setError(undefined); setOk(undefined);
    try {
      const blob = await shrink(file).catch(() => null);
      if (!blob) return setError("Cette image n'a pas pu être lue. Prenez la photo en JPEG ou PNG.");
      const s = await startUpload(d.id, "photo");
      if (s.error || !s.url || !s.path) return setError(s.error ?? "La photo n'a pas été envoyée. Réessayez.");
      if (!(await put(s.url, blob, "image/jpeg"))) return setError("La photo n'est pas partie : la connexion a coupé. Réessayez.");
      const r = await saveDeliveryPhoto(d.id, s.path);
      if (r.error) return setError(r.error);
      setOk("Photo ajoutée.");
    } finally {
      setBusy(false);
      if (photo.current) photo.current.value = "";
    }
  }

  if (editing) return <li><DeliveryForm {...p} d={d} mirrors={items} onDone={() => setEditing(false)} /></li>;

  return (
    <li className="delivery" data-delivery={d.status} data-delivery-mode={d.mode}>
      <div className="list-main">
        <span className="who">
          <strong>{van ? <Truck aria-hidden="true" strokeWidth={1.75} /> : <PackageCheck aria-hidden="true" strokeWidth={1.75} />}{" "}
            {van ? MODE_LABEL.van : d.courier}{van && d.install ? ", avec pose" : ""}</strong>
          <span className="meta">
            {d.planned_on ? formatDay(d.planned_on) : "Date à fixer"}
            {d.slot ? `, ${SLOT_LABEL[d.slot].toLowerCase()}` : ""}
            {van && d.driver ? `, ${d.driver}` : ""}
            {d.city ? `, ${d.city}` : ""}
          </span>
          {d.address && <span className="meta">{d.address}</span>}
          {!van && (d.tracking || d.cod_c > 0 || d.fee_c > 0) && (
            <span className="meta">
              {d.tracking && <>Suivi {d.tracking_url ? <a className="link" href={d.tracking_url} target="_blank" rel="noopener noreferrer">{d.tracking}</a> : d.tracking}</>}
              {d.cod_c > 0 && `${d.tracking ? ", " : ""}à encaisser ${formatMAD(d.cod_c)}`}
              {d.fee_c > 0 && `${d.tracking || d.cod_c > 0 ? ", " : ""}coursier ${formatMAD(d.fee_c)}`}
            </span>
          )}
          {items.length > 0 && items.length < p.mirrors.length && <span className="meta">{items.map((m) => m.label).join(", ")}</span>}
          {d.note && <span className="meta">{d.note}</span>}
          {d.status === "delivered" && d.signed_by && <span className="meta">Signé par {d.signed_by}</span>}
        </span>
        <span className={deliveryPill(d.status)}>{deliveryLabel(d.status, d.mode)}</span>

      </div>

      {d.signature && (
        // eslint-disable-next-line @next/next/no-img-element -- a short-lived private link
        <img className="signature" src={d.signature} alt={`Signature${d.signed_by ? ` de ${d.signed_by}` : ""}`} width={300} height={120} />
      )}

      {!p.locked && (
        <div className="row">
          {d.status === "planned" && (
            <button type="button" className="btn" disabled={pending} onClick={() => move("out")} data-delivery-out>
              <Truck aria-hidden="true" strokeWidth={1.75} />{van ? "En route" : "Remis au coursier"}
            </button>
          )}
          {open && !signing && (
            <button type="button" className={d.status === "out" ? "btn" : "btn btn-quiet"} disabled={pending} onClick={() => { setSigning(true); setCancelling(false); }} data-delivery-done>
              <Check aria-hidden="true" strokeWidth={1.75} />{van ? "Livrée" : "Reçue par le client"}
            </button>
          )}
          {d.status !== "cancelled" && (
            <label className={busy ? "btn btn-quiet is-busy" : "btn btn-quiet"} aria-disabled={busy || undefined} data-delivery-photo>
              <Camera aria-hidden="true" strokeWidth={1.75} />{busy ? "Envoi…" : "Photo"}
              <input ref={photo} type="file" accept="image/jpeg,image/png,image/webp,image/heic" capture="environment" className="sr-only" disabled={busy}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void sendPhoto(f); }} data-delivery-photo-input />
            </label>
          )}
          {d.status !== "cancelled" && (
            <a className="btn btn-quiet" href={`/admin/deliveries/${d.id}/bon`} target="_blank" rel="noopener" data-delivery-note>
              <FileText aria-hidden="true" strokeWidth={1.75} />Bon de livraison
            </a>
          )}
          {open && (
            <button type="button" className="btn btn-quiet" onClick={() => setEditing(true)} data-delivery-edit>
              <Pencil aria-hidden="true" strokeWidth={1.75} />Modifier
            </button>
          )}
          {open && !cancelling && (
            <button type="button" className="btn btn-quiet" onClick={() => { setCancelling(true); setSigning(false); }} data-delivery-cancel>
              <X aria-hidden="true" strokeWidth={1.75} />Annuler
            </button>
          )}
        </div>
      )}

      {cancelling && (
        <div className="panel stack-s" role="group" aria-label="Annuler la livraison">
          <p>Annuler cette livraison ? Ses miroirs pourront partir dans une autre.</p>
          <div className="row">
            <button type="button" className="btn btn-danger" disabled={pending} onClick={() => move("cancelled")} data-delivery-cancel-yes>Oui, annuler</button>
            <button type="button" className="btn btn-quiet" onClick={() => setCancelling(false)}>Non</button>
          </div>
        </div>
      )}

      {signing && (van
        ? <SignPanel deliveryId={d.id} busy={pending} onCancel={() => setSigning(false)} onError={setError}
            onDone={(sign) => move("delivered", sign)} />
        : (
          <div className="panel stack-s" role="group" aria-label="Confirmer la réception">
            <p>Le client a bien reçu le colis ?{d.cod_c > 0 ? ` Les ${formatMAD(d.cod_c)} encaissés seront notés « chez le coursier » jusqu'à ce qu'il les remette.` : ""}</p>
            <div className="row">
              <button type="button" className="btn" disabled={pending} onClick={() => move("delivered")} data-delivery-done-yes>Oui, reçue</button>
              <button type="button" className="btn btn-quiet" onClick={() => setSigning(false)}>Pas encore</button>
            </div>
          </div>
        ))}

      {error && <Alert kind="bad">{error}</Alert>}
      {ok && <Alert kind="ok">{ok}</Alert>}
    </li>
  );
}

/** the client signs with a finger; the drawing goes to storage as a PNG before the delivery is marked done */
function SignPanel({ deliveryId, busy, onCancel, onDone, onError }: {
  deliveryId: string; busy: boolean; onCancel: () => void; onDone: (sign: { by: string; path: string } | null) => void; onError: (e?: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  const [name, setName] = useState("");
  const [sending, setSending] = useState(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const pen = useRef("black");

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const r = c.getBoundingClientRect(), k = window.devicePixelRatio || 1;
    c.width = Math.round(r.width * k);
    c.height = Math.round(r.height * k);
    const g = c.getContext("2d")!;
    g.scale(k, k);
    // the pad stays white paper in both themes, so the pen is the dark token
    pen.current = getComputedStyle(c).getPropertyValue("--a-pen").trim() || "black";
    g.lineWidth = 2.2; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = pen.current;
  }, []);

  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    last.current = at(e);
    const g = e.currentTarget.getContext("2d")!;
    g.beginPath(); g.arc(last.current.x, last.current.y, 1.1, 0, Math.PI * 2); g.fillStyle = pen.current; g.fill();
    setDrawn(true);
  };
  const moveTo = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!last.current) return;
    const p = at(e), g = e.currentTarget.getContext("2d")!;
    g.beginPath(); g.moveTo(last.current.x, last.current.y); g.lineTo(p.x, p.y); g.stroke();
    last.current = p;
  };
  const up = () => { last.current = null; };
  const clear = () => {
    const c = canvas.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setDrawn(false);
  };

  async function sign() {
    onError(undefined);
    setSending(true);
    try {
      const blob = await new Promise<Blob | null>((ok) => canvas.current!.toBlob(ok, "image/png"));
      if (!blob) return onError("La signature n'a pas pu être enregistrée. Réessayez.");
      const s = await startUpload(deliveryId, "signature");
      if (s.error || !s.url || !s.path) return onError(s.error ?? "La signature n'est pas partie. Réessayez.");
      if (!(await put(s.url, blob, "image/png"))) return onError("La signature n'est pas partie : la connexion a coupé. Réessayez.");
      onDone({ by: name, path: s.path });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="panel stack-s" role="group" aria-label="Signature du client" data-sign>
      <label className="field">
        <span>Nom de la personne qui reçoit <small>(facultatif)</small></span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="off" data-sign-name />
      </label>
      <div className="sign-box">
        <canvas ref={canvas} className="sign-pad" aria-label="Signez ici avec le doigt" role="img"
          onPointerDown={down} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} data-sign-pad />
        {!drawn && <span className="sign-hint" aria-hidden="true">Signez ici</span>}
      </div>
      <div className="row">
        <button type="button" className="btn" disabled={!drawn || busy || sending} onClick={() => void sign()} data-sign-ok>
          <Check aria-hidden="true" strokeWidth={1.75} />{sending ? "Envoi…" : "Livrée, avec la signature"}
        </button>
        <button type="button" className="btn btn-quiet" disabled={busy || sending} onClick={() => onDone(null)} data-sign-skip>Livrée, sans signature</button>
        {drawn && <button type="button" className="btn btn-quiet" onClick={clear}>Effacer</button>}
        <button type="button" className="btn btn-quiet" onClick={onCancel}>Fermer</button>
      </div>
    </div>
  );
}
