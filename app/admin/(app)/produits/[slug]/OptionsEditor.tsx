"use client";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { useT } from "@/app/admin/Providers";
import { FormField, checkLook, fieldLook, invalidLook, quietLook, toast } from "@/components/admin/ui";
import { cn } from "@/lib/admin/cn";
import type { GroupRow } from "@/lib/admin/productRows";
import { AddMenu, ChoicesTable, studioValue } from "./ChoicesTable";
import { type Change, type ChoiceDraft, type ErrorAt, type GroupDraft, type Guard, addKeys, blankChoice, newKey } from "./draft";

const input = cn(fieldLook, invalidLook);
const icon = cn(quietLook, "min-w-11 px-0 md:min-w-9");
const NO_COLOUR = "#cccccc"; // token-check: allow (a product's colour, not the page's)

/** a choice moved to another studio setting: the same code when the setting has it, else its first value */
function relink(v: ChoiceDraft, to: GroupRow | undefined): ChoiceDraft {
  const next = { ...v };
  delete next.studio;
  if (to) next.studio = studioValue(to.values.find((x) => x.id === v.id) ?? to.values[0]);
  return next;
}

/** Choices on top of size and finish (anti-fog, fixing, lettering): one block per option, its values in a table. */
export function OptionsEditor({ rows, onChange, error, presets, guard }: { rows: GroupDraft[]; onChange: Change<GroupDraft>; error: ErrorAt; presets: GroupRow[]; guard?: Guard }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  /** where the cursor goes once the blocks have been drawn again */
  const want = useRef<string | null>(null);
  useEffect(() => {
    const at = want.current ? box.current?.querySelector<HTMLElement>(want.current) : null;
    if (at) { want.current = null; at.focus(); }
  });
  const edit = (key: string, f: (g: GroupDraft) => GroupDraft) => onChange((now) => now.map((g) => (g.key === key ? f(g) : g)));
  const set = (key: string, x: Partial<GroupDraft>) => edit(key, (g) => ({ ...g, ...x }));
  const nameOf = (g: GroupDraft, i: number) => (t.lang === "en" ? g.en.trim() || g.fr.trim() : g.fr.trim()) || t("Option {n}", { n: i + 1 });
  const move = (i: number, by: number) => onChange((now) => { const next = [...now]; next.splice(i + by, 0, ...next.splice(i, 1)); return next; });
  const remove = (g: GroupDraft, i: number) => {
    const go = (also?: { undo: () => void }) => {
      want.current = "[data-add=option]";
      onChange((now) => now.filter((x) => x.key !== g.key));
      toast(t("{name} : retiré", { name: nameOf(g, i) }), { action: { label: t("Annuler"), onAction: () => { onChange((now) => (now.some((x) => x.key === g.key) ? now : [...now.slice(0, i), g, ...now.slice(i)])); also?.undo(); } } });
    };
    // photos that name this option: the page asks first (CON-311)
    if (guard?.({ on: g.key, name: nameOf(g, i) }, go)) return;
    go();
  };
  const add = (p: GroupRow | null) => {
    const g: GroupDraft = p ? addKeys(p) : { key: newKey(), id: "", fr: "", en: "", studio: "", looks: true, values: [blankChoice(), blankChoice()] };
    want.current = `[data-option="${g.key}"] input`;
    onChange((now) => [...now, g]);
  };
  return (
    <div ref={box} className="flex min-w-0 flex-col gap-4" data-options-editor>
      {rows.map((g, i) => {
        const name = nameOf(g, i);
        const studio = g.studio ? presets.find((p) => p.studio === g.studio) : undefined;
        const colours = g.values.some((v) => v.swatch);
        const few = error(`options.${g.key}.values`);
        return (
          <fieldset key={g.key} className="flex min-w-0 flex-col gap-4 rounded-[var(--radius-container)] border border-[var(--color-border)] p-3 sm:p-4" data-option={g.key} data-option-id={g.id || "new"}>
            <legend className="sr-only">{t("Option : {name}", { name })}</legend>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
                <FormField label={t("Nom de l’option (français)")} error={error(`options.${g.key}.fr`)}><input value={g.fr} className={input} onChange={(e) => set(g.key, { fr: e.target.value })} data-option-fr /></FormField>
                <FormField label={t("Nom de l’option (anglais)")}><input lang="en" value={g.en} placeholder={g.fr} className={input} onChange={(e) => set(g.key, { en: e.target.value })} data-option-en /></FormField>
              </div>
              <div className="flex gap-2 sm:pt-[1.625rem]">
                <button type="button" className={icon} aria-label={t("Monter {name}", { name })} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp aria-hidden size={16} strokeWidth={1.75} /></button>
                <button type="button" className={icon} aria-label={t("Descendre {name}", { name })} disabled={i === rows.length - 1} onClick={() => move(i, 1)}><ArrowDown aria-hidden size={16} strokeWidth={1.75} /></button>
                <button type="button" className={cn(icon, "max-sm:ms-auto hover:text-[var(--color-text-error)]")} aria-label={t("Retirer {name}", { name })} onClick={() => remove(g, i)} data-option-remove><Trash2 aria-hidden size={16} strokeWidth={1.75} /></button>
              </div>
            </div>
            <ChoicesTable
              path={`options.${g.key}.values`} label={t("Choix de {name}", { name })} rows={g.values} error={error} colours={colours} studio={studio} presets={studio?.values} addLabel={t("Ajouter un choix")}
              guard={guard && { on: g.key, ask: guard, prefix: `${name} : ` }}
              onChange={(next) => edit(g.key, (x) => ({ ...x, values: typeof next === "function" ? next(x.values) : next }))}
            />
            {few && <p className="field-error text-sm text-[var(--color-text-error)]" role="alert">{few}</p>}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--color-border)] pt-3">
              <label className={cn(checkLook, "-ms-2")}><input type="checkbox" checked={g.looks} onChange={(e) => set(g.key, { looks: e.target.checked })} data-option-looks />{t("Se voit sur les photos")}</label>
              <label className={cn(checkLook, "max-sm:-ms-2")}>
                <input type="checkbox" checked={colours} onChange={(e) => { const on = e.target.checked; edit(g.key, (x) => ({ ...x, values: x.values.map((v) => ({ ...v, swatch: on ? studio?.values.find((p) => p.id === v.id)?.swatch || NO_COLOUR : "" })) })); }} />
                {t("Montrer une couleur")}
              </label>
              {(presets.length > 0 || g.studio) && (
                <label className="flex min-h-11 min-w-0 items-center gap-2 text-sm max-sm:w-full sm:ms-auto md:min-h-9">
                  <span className="shrink-0">{t("Dans le studio 3D")}</span>
                  <select value={g.studio} className={cn(fieldLook, "sm:w-auto")} data-option-studio onChange={(e) => { const s = e.target.value; edit(g.key, (x) => ({ ...x, studio: s, values: x.values.map((v) => relink(v, presets.find((p) => p.studio === s))) })); }}>
                    <option value="">{t("Ne s’y voit pas")}</option>
                    {g.studio && !studio && <option value={g.studio}>{g.studio}</option>}
                    {presets.map((p) => <option key={p.studio} value={p.studio}>{t.lang === "en" ? p.en : p.fr}</option>)}
                  </select>
                </label>
              )}
            </div>
          </fieldset>
        );
      })}
      {!rows.length && <p className="rounded-[var(--radius-element)] border border-dashed border-[var(--color-border-emphasized)] px-4 py-5 text-center text-sm text-[var(--color-text-secondary)]">{t("Aucune option. Le client choisit seulement la taille et la finition.")}</p>}
      <div className="@container flex">
        <AddMenu name="option" label={t("Ajouter une option")} presets={presets.filter((p) => !rows.some((g) => g.studio === p.studio))} blank={t("Autre option, à remplir")} onPick={add} />
      </div>
    </div>
  );
}
