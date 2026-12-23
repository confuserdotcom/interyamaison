"use client";
import { useT } from "@/app/admin/Providers";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { RecordFact, RecordLayout, toast, useDraftSave } from "@/components/admin/ui";
import { Badge } from "@astryxdesign/core/Badge";
import { cn } from "@/lib/admin/cn";
import { formatMAD, toInput } from "@/lib/money";
import { LINE_KIND, QUOTE_STATUS, type LineKind } from "@/lib/quotes/labels";
import { type Line, type QuoteSums, isEmptyRow } from "@/lib/quotes/lines";
import { type QuoteDraft, saveDraft } from "../actions";
import { type SendInfo, useSendQuote } from "./send";

type Row = { key: string; id?: string; kind: LineKind; label: string; detail: string; qty: string; price: string; discount: string; design?: unknown };
export type Conditions = { valid_until: string; lead_time: string; deposit_pct: number; note: string };

let n = 0;
const key = () => `l${++n}`;
const toRow = (l: Line): Row => ({
  key: key(), id: l.id, kind: l.kind, label: l.label, detail: l.detail ?? "", qty: String(l.qty),
  // a price not set yet shows empty, so it has to be typed
  price: l.unit_c ? toInput(l.unit_c) : "", discount: l.discount_c ? toInput(l.discount_c) : "", design: l.design,
});
const blank = (kind: LineKind = "item", label = ""): Row => ({ key: key(), kind, label, detail: "", qty: "1", price: "", discount: "" });
/** what is saved and compared: everything but the React key, and no empty row */
const toDraft = (rows: Row[], cond: Conditions): QuoteDraft => ({
  lines: JSON.stringify(rows.filter((r) => !isEmptyRow(r)).map(({ key: _key, ...r }) => r)), ...cond,
});

/**
 * A quote being written, on the record page (spec D8, CON-184). It saves itself 800 ms after the
 * last change; nobody has to remember a button. The amounts are the server's: while a change is on
 * its way they are greyed, and the editor never works one out. Sending waits for the save, so the
 * client never gets something the screen doesn't show.
 */
export function QuoteDraftRecord({ id, number, version, manager, lines, conditions, sums: firstSums, send, back, title, meta, facts, notes, stock }: {
  id: string; number: string; version: number; manager: boolean; lines: Line[]; conditions: Conditions; sums: QuoteSums; send: SendInfo;
  back: { label: string; href: string }; title: string;
  /** the number and the day it was made */
  meta: ReactNode;
  facts: ReactNode;
  /** "Nouvelle version de…" and the like */
  notes: ReactNode;
  stock: ReactNode;
}) {
  const t = useT();
  const [rows, setRows] = useState<Row[]>(() => (lines.length ? lines.map(toRow) : [blank()]));
  const [cond, setCond] = useState(conditions);
  const [opened, setOpened] = useState<string[]>([]);
  const list = useRef<HTMLOListElement>(null);
  const focusNext = useRef<string | null>(null);
  const [firstDraft] = useState(() => toDraft(rows, cond));
  const saver = useDraftSave<QuoteDraft, QuoteSums>({ draft: firstDraft, version, save: (d, v) => saveDraft(id, v, d) });
  const { clean, change } = saver;
  const sums = saver.result ?? firstSums;
  useEffect(() => { change(toDraft(rows, cond)); }, [rows, cond, change]);

  // a new line takes the cursor, and a refused one shows itself
  useEffect(() => {
    if (!focusNext.current) return;
    list.current?.querySelector<HTMLInputElement>(`[data-key="${focusNext.current}"] input[name="label"]`)?.focus();
    focusNext.current = null;
  }, [rows]);

  const set = (k: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === k ? { ...r, ...patch } : r)));
  const add = (row: Row, after?: string) => {
    focusNext.current = row.key;
    setRows((rs) => { const i = rs.findIndex((r) => r.key === after); return i < 0 ? [...rs, row] : [...rs.slice(0, i + 1), row, ...rs.slice(i + 1)]; });
  };
  const remove = (r: Row, at: number) => {
    setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : [blank()]));
    if (!isEmptyRow(r)) toast(t("« {label} » retirée", { label: r.label || t("Ligne {n}", { n: at + 1 }) }), { action: { label: t("Annuler"), onAction: () => setRows((rs) => [...rs.slice(0, at), r, ...rs.slice(at)]) } });
  };
  const onEnter = (e: KeyboardEvent<HTMLInputElement>, k: string) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    add(blank(), k);
  };

  // amounts and refusals come back for the rows that were sent: the empty ones are not among them
  const filled = rows.filter((r) => !isEmptyRow(r)).map((r) => r.key);
  const badKey = saver.line ? filled[saver.line - 1] : null;
  // the page catches up a moment after the save: until then its message and PDF are the previous ones
  const ready = clean && saver.version === version;
  const off = !ready ? t("Le devis s'enregistre : un instant.") : send.blocked;
  const out = useSendQuote({ id, number, version, send, total: sums.total, unpriced: sums.unpriced, draft: true, off });
  const amount = cn("tabular-nums transition-opacity", !clean && "opacity-50");

  return (
    <RecordLayout
      back={back} title={title}
      status={<span data-quote-status="draft"><Badge label={t(QUOTE_STATUS.draft)} variant="neutral" /></span>}
      primary={out.first} send={out.items} menu={out.pdf}
      intro={
        <>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <p className="meta">{meta}</p>
            <DraftStatus saver={saver} />
          </div>
          {clean && send.blocked && <p className="muted" data-send-blocked>{send.blocked}</p>}
          {saver.phase === "conflict" && (
            <div className="alert alert-bad" role="alert" data-draft-conflict>
              <span>{saver.error}</span>
              <button type="button" className="btn btn-quiet btn-small" onClick={() => window.location.reload()}>{t("Recharger")}</button>
            </div>
          )}
          {notes}
          {out.panel}
        </>
      }
      facts={
        <>
          <RecordFact label={t("Total")}><strong className={amount} data-fact-total>{formatMAD(sums.total)}</strong></RecordFact>
          {facts}
        </>
      }
    >
      <section className="card stack" aria-labelledby="h-lines" data-quote-editor>
        <h2 id="h-lines">{t("Lignes du devis")}</h2>
        {/* one row of cells per line; on a phone the same cells fold onto three short rows */}
        <div className="qtable" data-discount={manager || rows.some((r) => r.discount) ? "" : undefined}>
          <div className="qtable-head" aria-hidden="true">
            <span>{t("Libellé")}</span><span>{t("Qté")}</span><span>{t("Prix unitaire")}</span><span className="qtable-discount">{t("Remise (MAD)")}</span><span>{t("Total")}</span><span /></div>
          <ol ref={list}>
            {rows.map((r, i) => {
              const wide = opened.includes(r.key);
              const at = filled.indexOf(r.key);
              const total = at < 0 ? undefined : sums.lines[at];
              const of = (field: string) => `${field}, ${t("Ligne {n}", { n: i + 1 }).toLowerCase()}`;
              const bad = badKey === r.key;
              // only the box that is wrong turns red: a refused discount used to colour the name and the price
              const wrong = (field: string) => (bad && saver.field === field) || undefined;
              return (
                <li key={r.key} data-line={i + 1} data-key={r.key} data-bad={bad ? "" : undefined}>
                  <div className="qtable-row">
                    <input name="label" value={r.label} maxLength={160} aria-label={of(t("Libellé"))} aria-invalid={wrong("label")} placeholder={t("Ce que vous vendez")}
                      onChange={(e) => set(r.key, { label: e.target.value })} onKeyDown={(e) => onEnter(e, r.key)} />
                    <label><span>{t("Qté")}</span>
                      <input name="qty" inputMode="numeric" value={r.qty} aria-label={of(t("Quantité"))} aria-invalid={wrong("qty")} onFocus={(e) => e.target.select()} onChange={(e) => set(r.key, { qty: e.target.value })} onKeyDown={(e) => onEnter(e, r.key)} /></label>
                    <label><span>{t("Prix unitaire")}</span>
                      <input name="price" inputMode="decimal" value={r.price} placeholder="0" aria-label={of(t("Prix unitaire (MAD)"))} aria-invalid={wrong("price")} onChange={(e) => set(r.key, { price: e.target.value })} onKeyDown={(e) => onEnter(e, r.key)} /></label>
                    {(manager || r.discount) && (
                      <label className="qtable-discount"><span>{t("Remise (MAD)")}</span>
                        <input name="discount" inputMode="decimal" value={r.discount} placeholder="0" readOnly={!manager} aria-label={of(t("Remise (MAD)"))} aria-invalid={wrong("discount")}
                          title={manager ? undefined : t("Seul le gérant change une remise")} onChange={(e) => set(r.key, { discount: e.target.value })} onKeyDown={(e) => onEnter(e, r.key)} /></label>
                    )}
                    <output className={cn("qtable-total", amount)} aria-label={of(t("Total"))} data-line-total={total}>{total === undefined ? "–" : formatMAD(total)}</output>
                    <button type="button" className="qtable-more" aria-expanded={wide} aria-label={of(t("Détail"))} data-line-more
                      onClick={() => setOpened((o) => (wide ? o.filter((k) => k !== r.key) : [...o, r.key]))}><ChevronDown aria-hidden="true" strokeWidth={1.75} /></button>
                  </div>
                  {!wide && r.detail && <p className="qtable-peek">{r.detail.split("\n").join(" · ")}</p>}
                  {wide && (
                    <div className="qtable-detail">
                      <label className="field">
                        <span>{t("Détail")} <small>{t("(facultatif, lu par le client)")}</small></span>
                        <textarea rows={Math.min(8, Math.max(2, r.detail.split("\n").length))} value={r.detail} maxLength={1000} onChange={(e) => set(r.key, { detail: e.target.value })} />
                      </label>
                      <div className="qtable-detail-foot">
                        <label className="field">
                          <span>{t("Type")}</span>
                          <select value={r.kind} onChange={(e) => set(r.key, { kind: e.target.value as LineKind })}>
                            {(Object.keys(LINE_KIND) as LineKind[]).map((k) => <option key={k} value={k}>{t(LINE_KIND[k])}</option>)}
                          </select>
                        </label>
                        <button type="button" className="btn btn-quiet" data-line-remove onClick={() => remove(r, i)}><Trash2 aria-hidden="true" strokeWidth={1.75} />{t("Retirer la ligne {n}", { n: i + 1 })}</button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
        <div className="row">
          <button type="button" className="btn btn-quiet btn-small" data-add="item" onClick={() => add(blank())}><Plus aria-hidden="true" strokeWidth={1.75} />{t("Ajouter une ligne")}</button>
          {(["delivery", "install"] as const).filter((k) => !rows.some((r) => r.kind === k)).map((k) => (
            <button key={k} type="button" className="btn btn-quiet btn-small" data-add={k} onClick={() => add(blank(k, k === "delivery" ? "Livraison" : "Pose"))}>
              <Plus aria-hidden="true" strokeWidth={1.75} />{k === "delivery" ? t("Livraison") : t("Pose")}</button>
          ))}
        </div>
        {saver.phase === "failed" && saver.line !== null && <p className="alert alert-bad" data-line-error>{saver.error}</p>}
        <dl className={cn("qtotals", amount)} aria-live="polite">
          {sums.fees > 0 && <div><dt>{t("Articles")}</dt><dd>{formatMAD(sums.items)}</dd></div>}
          {sums.fees > 0 && <div><dt>{t("Livraison et pose")}</dt><dd>{formatMAD(sums.fees)}</dd></div>}
          <div className="qtotal"><dt>{t("Total")}</dt><dd data-total={sums.total}>{formatMAD(sums.total)}</dd></div>
          {cond.deposit_pct > 0 && <div><dt>{t("Acompte")} ({cond.deposit_pct} %)</dt><dd>{formatMAD(sums.deposit)}</dd></div>}
        </dl>
      </section>

      <section className="card stack" aria-labelledby="h-cond" data-quote-conditions>
        <h2 id="h-cond">{t("Conditions")}</h2>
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
      </section>
      {stock}
    </RecordLayout>
  );
}

/** "Brouillon enregistré · il y a 3 s", or why it is not and Réessayer. A screen reader hears the state, not the seconds */
function DraftStatus({ saver }: { saver: Pick<ReturnType<typeof useDraftSave>, "phase" | "savedAt" | "error" | "retry"> }) {
  const t = useT();
  const { phase, savedAt, error, retry } = saver;
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (phase !== "saved" || !savedAt) return;
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [phase, savedAt]);
  const s = savedAt ? Math.max(0, Math.round((Math.max(now, savedAt) - savedAt) / 1000)) : 0;
  return (
    <p className="meta" data-draft={phase}>
      <span role="status">{phase === "saved" ? t("Brouillon enregistré") : phase === "failed" ? `${t("Pas enregistré")} : ${error}` : phase === "conflict" ? t("Modifié ailleurs") : t("Enregistrement…")}</span>
      {phase === "saved" && savedAt !== null && <span aria-hidden="true"> · {s < 2 ? t("à l'instant") : s < 60 ? t("il y a {n} s", { n: s }) : t("il y a {n} min", { n: Math.floor(s / 60) })}</span>}
      {phase === "failed" && <> · <button type="button" className="link-btn link" data-draft-retry onClick={retry}>{t("Réessayer")}</button></>}
    </p>
  );
}
