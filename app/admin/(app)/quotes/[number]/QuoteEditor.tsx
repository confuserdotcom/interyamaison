"use client";
import { useT } from "@/app/admin/Providers";
import { Mail, MessageCircle, Plus, Send, Trash2 } from "lucide-react";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { formatMAD, parseMAD, toInput } from "@/lib/money";
import { LINE_KIND, type LineKind } from "@/lib/quotes/labels";
import { type Line, totals } from "@/lib/quotes/lines";
import { Alert } from "../../../Alert";
import { type ActState, emailQuote, markSent, saveQuote } from "../actions";
import { PdfButtons } from "../PdfButtons";

const start: ActState = { seq: 0 };

type Row = { key: string; id?: string; kind: LineKind; label: string; detail: string; qty: string; price: string; discount: string; design?: unknown };
export type Conditions = { valid_until: string; lead_time: string; deposit_pct: number; note: string };
export type SendInfo = {
  /** wa.me link with the saved quote written in, or null without a phone */
  whatsapp: string | null;
  email: string | null;
  emailOn: boolean;
  subject: string;
  body: string;
  /** why it can't be sent yet (empty, expired), or null */
  blocked: string | null;
  /** the saved quote as a PDF */
  pdf: { href: string; name: string };
};

let n = 0;
const key = () => `l${++n}`;
const toRow = (l: Line): Row => ({
  key: key(), id: l.id, kind: l.kind, label: l.label, detail: l.detail ?? "", qty: String(l.qty),
  // a price not set yet shows empty, so it has to be typed
  price: l.unit_c ? toInput(l.unit_c) : "", discount: l.discount_c ? toInput(l.discount_c) : "", design: l.design,
});
const blank = (kind: LineKind = "item", label = ""): Row => ({ key: key(), kind, label, detail: "", qty: "1", price: "", discount: "" });
/** what is saved and compared: everything but the React key */
const strip = (rows: Row[]) =>
  rows.map((r) => ({ id: r.id, kind: r.kind, label: r.label, detail: r.detail, qty: r.qty, price: r.price, discount: r.discount, design: r.design }));

/**
 * The draft: its lines and conditions, saved together; the totals follow what
 * is typed. Sending works on the saved quote only, so the client never gets
 * something the screen doesn't show.
 */
export function QuoteEditor({ id, version, manager, lines, conditions, send }: {
  id: string; version: number; manager: boolean; lines: Line[]; conditions: Conditions; send: SendInfo;
}) {
  const t = useT();
  const initial = useMemo(() => (lines.length ? lines.map(toRow) : [blank()]), [lines]);
  const [rows, setRows] = useState<Row[]>(initial);
  const [cond, setCond] = useState(conditions);
  const [state, act, busy] = useActionState(saveQuote, start);
  // a save (ours or someone else's) brings a new version: start again from what is stored
  const [seen, setSeen] = useState(version);
  if (seen !== version) {
    setSeen(version);
    setRows(initial);
    setCond(conditions);
  }
  const dirty = JSON.stringify(strip(rows)) !== JSON.stringify(strip(initial)) || JSON.stringify(cond) !== JSON.stringify(conditions);
  const form = useRef<HTMLFormElement>(null);

  // focus the line the save refused
  useEffect(() => {
    if (state.line) form.current?.querySelector<HTMLInputElement>(`[data-line="${state.line}"] input[name="label"]`)?.focus();
  }, [state]);

  const set = (k: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === k ? { ...r, ...patch } : r)));
  const live = totals(
    rows.map((r) => ({ kind: r.kind, qty: Math.max(0, Math.trunc(Number(r.qty) || 0)), unit_c: parseMAD(r.price) ?? 0, discount_c: parseMAD(r.discount) ?? 0 })),
    Math.min(100, Math.max(0, cond.deposit_pct || 0)),
  );

  return (
    <>
      <form ref={form} action={act} className="card stack" aria-labelledby="h-lines" data-quote-editor>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="version" value={version} />
        <input type="hidden" name="seq" value={state.seq} />
        <input type="hidden" name="lines" value={JSON.stringify(strip(rows))} />
        <h2 id="h-lines">{t("Lignes du devis")}</h2>
        <ol className="qedit">
          {rows.map((r, i) => (
            <li key={r.key} data-line={i + 1}>
              <fieldset className="stack-s">
                <legend className="sr-only">{t("Ligne {n}", { n: i + 1 })}</legend>
                <div className="qedit-top">
                  <label className="field">
                    <span>{t("Libellé")}</span>
                    <input name="label" value={r.label} maxLength={160} onChange={(e) => set(r.key, { label: e.target.value })} aria-invalid={state.line === i + 1 || undefined} />
                  </label>
                  <label className="field qedit-kind">
                    <span>{t("Type")}</span>
                    <select value={r.kind} onChange={(e) => set(r.key, { kind: e.target.value as LineKind })}>
                      {(Object.keys(LINE_KIND) as LineKind[]).map((k) => <option key={k} value={k}>{t(LINE_KIND[k])}</option>)}
                    </select>
                  </label>
                </div>
                <label className="field">
                  <span>{t("Détail")} <small>{t("(facultatif, lu par le client)")}</small></span>
                  <textarea rows={r.detail.split("\n").length > 2 ? 4 : 2} value={r.detail} maxLength={1000} onChange={(e) => set(r.key, { detail: e.target.value })} />
                </label>
                <div className="qedit-nums">
                  <label className="field">
                    <span>{t("Quantité")}</span>
                    <input name="qty" inputMode="numeric" value={r.qty} onChange={(e) => set(r.key, { qty: e.target.value })} />
                  </label>
                  <label className="field">
                    <span>{t("Prix unitaire (MAD)")}</span>
                    <input name="price" inputMode="decimal" value={r.price} placeholder="0" onChange={(e) => set(r.key, { price: e.target.value })} />
                  </label>
                  {(manager || r.discount) && (
                    <label className="field">
                      <span>{t("Remise (MAD)")}</span>
                      <input name="discount" inputMode="decimal" value={r.discount} readOnly={!manager}
                        title={manager ? undefined : t("Seul le gérant change une remise")} onChange={(e) => set(r.key, { discount: e.target.value })} />
                    </label>
                  )}
                </div>
                {rows.length > 1 && (
                  <button type="button" className="link-btn link qedit-remove" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                    <Trash2 aria-hidden="true" className="inline-icon" />{t("Retirer la ligne {n}", { n: i + 1 })}
                  </button>
                )}
              </fieldset>
            </li>
          ))}
        </ol>
        <div className="row">
          <button type="button" className="btn btn-quiet btn-small" data-add="item" onClick={() => setRows((rs) => [...rs, blank()])}><Plus aria-hidden="true" strokeWidth={1.75} />{t("Ajouter une ligne")}</button>
          {!rows.some((r) => r.kind === "delivery") && (
            <button type="button" className="btn btn-quiet btn-small" data-add="delivery" onClick={() => setRows((rs) => [...rs, blank("delivery", "Livraison")])}><Plus aria-hidden="true" strokeWidth={1.75} />{t("Livraison")}</button>
          )}
          {!rows.some((r) => r.kind === "install") && (
            <button type="button" className="btn btn-quiet btn-small" data-add="install" onClick={() => setRows((rs) => [...rs, blank("install", "Pose")])}><Plus aria-hidden="true" strokeWidth={1.75} />{t("Pose")}</button>
          )}
        </div>

        <h2>{t("Conditions")}</h2>
        <div className="grid-2">
          <label className="field">
            <span>{t("Valable jusqu'au")}</span>
            <input type="date" name="valid_until" value={cond.valid_until} onChange={(e) => setCond({ ...cond, valid_until: e.target.value })} />
          </label>
          <label className="field">
            <span>{t("Délai de fabrication")}</span>
            <input name="lead_time" value={cond.lead_time} maxLength={80} placeholder={t("3 à 4 semaines")} onChange={(e) => setCond({ ...cond, lead_time: e.target.value })} />
          </label>
          <label className="field">
            <span>{t("Acompte à la commande (%)")}</span>
            <input name="deposit_pct" inputMode="numeric" value={String(cond.deposit_pct)} onChange={(e) => setCond({ ...cond, deposit_pct: Number(e.target.value.replace(/\D/g, "").slice(0, 3)) || 0 })} />
          </label>
        </div>
        <label className="field">
          <span>{t("Mot pour le client")} <small>{t("(facultatif)")}</small></span>
          <textarea name="note" rows={2} maxLength={2000} value={cond.note} onChange={(e) => setCond({ ...cond, note: e.target.value })} />
        </label>

        <dl className="qtotals" aria-live="polite">
          {live.fees > 0 && <div><dt>{t("Articles")}</dt><dd>{formatMAD(live.items)}</dd></div>}
          {live.fees > 0 && <div><dt>{t("Livraison et pose")}</dt><dd>{formatMAD(live.fees)}</dd></div>}
          <div className="qtotal"><dt>{t("Total")}</dt><dd data-total={live.total}>{formatMAD(live.total)}</dd></div>
          {cond.deposit_pct > 0 && <div><dt>{t("Acompte")} ({cond.deposit_pct} %)</dt><dd>{formatMAD(live.deposit)}</dd></div>}
        </dl>

        {state.error && <Alert kind="bad">{t(state.error)}</Alert>}
        <div className="row">
          <button className="btn" data-save disabled={busy || !dirty}>{busy ? t("Enregistrement…") : t("Enregistrer le devis")}</button>
          {state.ok && !dirty && <span className="msg-ok" role="status">{t(state.ok)}</span>}
          {dirty && <span className="meta" data-dirty>{t("Modifications non enregistrées")}</span>}
        </div>
      </form>
      <SendCard id={id} version={version} send={send} dirty={dirty} />
    </>
  );
}

/** the three ways out; each needs the saved quote */
function SendCard({ id, version, send, dirty }: { id: string; version: number; send: SendInfo; dirty: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, run] = useTransition();
  const mark = (channel: "whatsapp" | "email" | "other") => run(async () => setError((await markSent(id, version, channel)).error));
  const mailto = send.email ? `mailto:${send.email}?subject=${encodeURIComponent(send.subject)}&body=${encodeURIComponent(send.body)}` : null;
  const why = dirty ? t("Enregistrez le devis avant de l'envoyer.") : send.blocked;

  return (
    <section className="card stack" aria-labelledby="h-send" data-send-card>
      <h2 id="h-send">{t("Envoyer au client")}</h2>
      {why ? <p className="muted" data-send-blocked>{why}</p> : <p className="muted">{t("Le devis part tel qu'il est enregistré ; il ne se modifie plus ensuite.")}</p>}
      <div className="reply-bar">
        {send.whatsapp && (why
          ? <button type="button" className="btn btn-wa" disabled><MessageCircle aria-hidden="true" strokeWidth={1.75} />WhatsApp</button>
          : <a className="btn btn-wa" href={send.whatsapp} target="_blank" rel="noopener" data-send="whatsapp" onClick={() => mark("whatsapp")}><MessageCircle aria-hidden="true" strokeWidth={1.75} />WhatsApp</a>)}
        {send.email && send.emailOn && (
          <button type="button" className="btn btn-quiet" disabled={!!why} data-send="email" aria-expanded={open} onClick={() => setOpen(!open)}><Mail aria-hidden="true" strokeWidth={1.75} />E-mail</button>
        )}
        {send.email && !send.emailOn && mailto && (why
          ? <button type="button" className="btn btn-quiet" disabled><Mail aria-hidden="true" strokeWidth={1.75} />E-mail</button>
          : <a className="btn btn-quiet" href={mailto} data-send="email" onClick={() => mark("email")}><Mail aria-hidden="true" strokeWidth={1.75} />E-mail</a>)}
        <button type="button" className="btn btn-quiet" disabled={!!why || pending} data-send="other" onClick={() => mark("other")}><Send aria-hidden="true" strokeWidth={1.75} />{t("Remis autrement")}</button>
      </div>
      <PdfButtons href={send.pdf.href} name={send.pdf.name} disabled={dirty ? why : null} onShared={why ? undefined : () => mark("other")} />
      {error && <Alert kind="bad">{t(error)}</Alert>}
      {open && !why && <EmailQuoteForm id={id} version={version} to={send.email!} subject={send.subject} body={send.body} onDone={() => setOpen(false)} />}
    </section>
  );
}

export function EmailQuoteForm({ id, version, to, subject, body, onDone }: { id: string; version: number; to: string; subject: string; body: string; onDone: () => void }) {
  const t = useT();
  const [state, act, busy] = useActionState(emailQuote, start);
  useEffect(() => { if (state.ok) onDone(); }, [state, onDone]);
  return (
    <form action={act} className="panel stack" data-email-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="seq" value={state.seq} />
      <p className="meta">{t("À : {to}", { to })}</p>

      <label className="field">
        <span>{t("Objet")}</span>
        <input name="subject" defaultValue={subject} maxLength={200} required />
      </label>
      <label className="field">
        <span>{t("Message")}</span>
        <textarea name="body" rows={12} defaultValue={body} maxLength={8000} required />
      </label>
      {state.error && <Alert kind="bad">{t(state.error)}</Alert>}
      <div className="row">
        <button className="btn" disabled={busy}>{busy ? t("Envoi…") : t("Envoyer l'e-mail")}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>{t("Annuler")}</button>
      </div>
    </form>
  );
}
