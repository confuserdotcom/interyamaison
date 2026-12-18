"use client";
import { Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useT } from "@/app/admin/Providers";
import { FormField, fieldLook, invalidLook, quietLook, toast } from "@/components/admin/ui";
import { cn } from "@/lib/admin/cn";
import { type Change, type ErrorAt, type RefPair, type RuleDraft, type RuleTarget, newKey } from "./draft";

const input = cn(fieldLook, invalidLook);
const icon = cn(quietLook, "min-w-11 px-0 md:min-w-9");
const pick = cn(fieldLook, invalidLook, "w-auto min-w-0 max-w-full");
const word = "text-sm font-medium text-[var(--color-text-secondary)]";
const errorLook = "field-error text-sm text-[var(--color-text-error)]";

/** what the page knows of one card as it stands: its own problems, and how many combinations it takes away */
export type RuleNote = { faults: string[]; reach?: { removed: number; of: number } };

type Side = "when" | "not";

/**
 * "Ce qui ne va pas ensemble" (ADR 0014, CON-170): each rule a sentence built from pickers, "Si la taille
 * est 60 × 90, alors pas d’anti-buée : oui", and the reason the client reads. Only this product's own
 * sizes, finishes and options can be picked, so a code is never typed.
 */
export function RulesEditor({ rows, onChange, error, targets, notes }: {
  rows: RuleDraft[]; onChange: Change<RuleDraft>; error: ErrorAt; targets: RuleTarget[]; notes: Map<string, RuleNote>;
}) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const want = useRef<string | null>(null);
  useEffect(() => {
    const at = want.current ? box.current?.querySelector<HTMLElement>(want.current) : null;
    if (at) { want.current = null; at.focus(); }
  });

  const lang = (x: { fr: string; en: string }) => (t.lang === "en" ? x.en.trim() || x.fr.trim() : x.fr.trim());
  const dimName = (x: RuleTarget) => (x.on === "size" ? t("Taille") : x.on === "finish" ? t("Finition") : lang(x.group!) || t("Option sans nom"));
  const edit = (key: string, f: (r: RuleDraft) => RuleDraft) => onChange((now) => now.map((r) => (r.key === key ? f(r) : r)));
  const setPair = (r: RuleDraft, side: Side, k: string, x: Partial<RefPair>) => edit(r.key, (y) => ({ ...y, [side]: y[side].map((p) => (p.key === k ? { ...p, ...x } : p)) }));
  const addPair = (r: RuleDraft, side: Side) => {
    const p: RefPair = { key: newKey(), on: "", v: "" };
    want.current = `[data-rule="${r.key}"] [data-pair="${p.key}"] select`;
    edit(r.key, (y) => ({ ...y, [side]: [...y[side], p] }));
  };
  const dropPair = (r: RuleDraft, side: Side, k: string) => {
    want.current = `[data-rule="${r.key}"] [data-add-pair=${side}]`;
    edit(r.key, (y) => ({ ...y, [side]: y[side].filter((p) => p.key !== k) }));
  };
  const nameOf = (i: number) => t("Règle {n}", { n: i + 1 });
  const remove = (r: RuleDraft, i: number) => {
    want.current = "[data-add-rule]";
    onChange((now) => now.filter((x) => x.key !== r.key));
    toast(t("{name} : retiré", { name: nameOf(i) }), { action: { label: t("Annuler"), onAction: () => onChange((now) => (now.some((x) => x.key === r.key) ? now : [...now.slice(0, i), r, ...now.slice(i)])) } });
  };
  const add = () => {
    // the size first: most rules start from it; then the first option, else the finish
    const then = targets.find((x) => x.on !== "size" && x.on !== "finish") ?? targets.find((x) => x.on === "finish");
    const r: RuleDraft = { key: newKey(), when: [{ key: newKey(), on: "size", v: "" }], not: [{ key: newKey(), on: then?.on ?? "", v: "" }], fr: "", en: "" };
    want.current = `[data-rule="${r.key}"] [data-pair] select:last-of-type`;
    onChange((now) => [...now, r]);
  };

  /** one "choice is value" pair: two pickers; a removed row or an unknown code stays visible until changed */
  const pair = (r: RuleDraft, side: Side, p: RefPair, i: number, all: RefPair[]) => {
    const target = targets.find((x) => x.on === p.on);
    const gone = p.on.startsWith("=") || (!!p.on && !target);
    const staleValue = p.v && !target?.values.some((x) => x.row.key === p.v);
    const which = side === "when" ? t("Si") : t("Alors pas");
    return (
      <span key={p.key} className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-2" data-pair={p.key}>
        {i > 0 && <span className={word}>{side === "when" ? t("et") : t("ni")}</span>}
        <select
          value={p.on} className={pick} aria-label={t("{side} : le choix", { side: which })} data-pair-on
          onChange={(e) => setPair(r, side, p.key, { on: e.target.value, v: "" })}
        >
          {!p.on && <option value="">{t("Choisir…")}</option>}
          {gone && <option value={p.on}>{t("{code} (n’existe plus)", { code: p.on.replace(/^=/, "") })}</option>}
          {targets.map((x) => <option key={x.on} value={x.on} disabled={x.on !== p.on && (side === "when" ? all.some((y) => y.on === x.on) : r.when.some((y) => y.on === x.on))}>{dimName(x)}</option>)}
        </select>
        <span className={word}>{side === "when" ? t("est") : ":"}</span>
        <select
          value={p.v} className={pick} aria-label={t("{side} : la valeur", { side: which })} disabled={!target} data-pair-v
          onChange={(e) => setPair(r, side, p.key, { v: e.target.value })}
        >
          {!p.v && <option value="">{t("Choisir…")}</option>}
          {staleValue && <option value={p.v}>{t("{code} (n’existe plus)", { code: p.v.replace(/^=/, "") })}</option>}
          {target?.values.map((x) => <option key={x.row.key} value={x.row.key}>{lang(x.row) || x.code}</option>)}
        </select>
        {all.length > 1 && (
          <button type="button" className={icon} aria-label={t("Retirer ce choix")} onClick={() => dropPair(r, side, p.key)} data-drop-pair><X aria-hidden size={16} strokeWidth={1.75} /></button>
        )}
      </span>
    );
  };

  const line = (r: RuleDraft, side: Side) => {
    const message = error(`rules.${r.key}.${side}`);
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2" data-side={side}>
          <span className={cn(word, "w-full sm:w-auto sm:min-w-16")}>{side === "when" ? t("Si") : t("Alors pas")}</span>
          {r[side].map((p, i, all) => pair(r, side, p, i, all))}
          <button type="button" className={cn(quietLook, "gap-1.5")} onClick={() => addPair(r, side)} data-add-pair={side}>
            <Plus aria-hidden size={16} strokeWidth={1.75} />{side === "when" ? t("et…") : t("ni…")}
          </button>
        </div>
        {message && <p className={errorLook} role="alert">{message}</p>}
      </div>
    );
  };

  return (
    <div ref={box} className="flex min-w-0 flex-col gap-4" data-rules-editor>
      {rows.map((r, i) => {
        const note = notes.get(r.key);
        const own = error(`rules.${r.key}`);
        const faults = note?.faults.length ? note.faults : own ? [own] : [];
        return (
          <fieldset key={r.key} className="flex min-w-0 flex-col gap-4 rounded-[var(--radius-container)] border border-[var(--color-border)] p-3 sm:p-4" data-rule={r.key}>
            <legend className="sr-only">{nameOf(i)}</legend>
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold">{nameOf(i)}</span>
              {note?.reach && (
                <span className="text-sm text-[var(--color-text-secondary)]" data-rule-reach>
                  {t("Retire {n} combinaisons sur {of}", { n: note.reach.removed, of: note.reach.of })}
                </span>
              )}
              <button type="button" className={cn(icon, "ms-auto hover:text-[var(--color-text-error)]")} aria-label={t("Retirer {name}", { name: nameOf(i) })} onClick={() => remove(r, i)} data-rule-remove>
                <Trash2 aria-hidden size={16} strokeWidth={1.75} />
              </button>
            </div>
            {line(r, "when")}
            {line(r, "not")}
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <FormField label={t("Raison lue par le client (français)")} error={error(`rules.${r.key}.fr`)}>
                <input value={r.fr} className={input} placeholder={t("Ex. : l’anti-buée commence à Ø 80 cm.")} onChange={(e) => { const s = e.target.value; edit(r.key, (y) => ({ ...y, fr: s })); }} data-rule-fr />
              </FormField>
              <FormField label={t("Raison lue par le client (anglais)")}>
                <input lang="en" value={r.en} className={input} placeholder={r.fr} onChange={(e) => { const s = e.target.value; edit(r.key, (y) => ({ ...y, en: s })); }} data-rule-en />
              </FormField>
            </div>
            {faults.map((m) => <p key={m} className={errorLook} role="alert" data-rule-fault>{m}</p>)}
          </fieldset>
        );
      })}
      {!rows.length && (
        <p className="rounded-[var(--radius-element)] border border-dashed border-[var(--color-border-emphasized)] px-4 py-5 text-center text-sm text-[var(--color-text-secondary)]">
          {t("Aucune règle : tout va avec tout.")}
        </p>
      )}
      <div className="flex">
        <button type="button" className={cn(quietLook, "gap-1.5 max-sm:w-full")} onClick={add} disabled={!targets.length} data-add-rule>
          <Plus aria-hidden size={16} strokeWidth={1.75} />{t("Ajouter une règle")}
        </button>
      </div>
    </div>
  );
}
