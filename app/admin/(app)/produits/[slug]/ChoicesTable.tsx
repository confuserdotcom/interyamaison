"use client";
import { ChevronDown, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/app/admin/Providers";
import { MoneyInput, RowCell, RowTable, SwatchInput, fieldLook, invalidLook, quietLook } from "@/components/admin/ui";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/admin/ui/menu";
import { cn } from "@/lib/admin/cn";
import type { ChoiceRow, GroupRow } from "@/lib/admin/productRows";
import { type Change, type ChoiceDraft, type ErrorAt, type Guard, blankChoice, newKey } from "./draft";

const input = cn(fieldLook, invalidLook);
/** what the studio gets for a value: its own code unless it says otherwise; null is "nothing" */
export const studioValue = (r: ChoiceRow) => (r.studio === undefined ? r.id : r.studio);

/** "Ajouter ▾": what the 3D studio knows, ready filled in, then a blank one */
export function AddMenu<P extends { id: string; fr: string; en: string }>({ label, presets, blank, onPick, dot, name }: {
  label: string; presets: P[]; blank: string; onPick: (p: P | null) => void; dot?: (p: P) => string; name: string;
}) {
  const t = useT();
  return (
    <Menu>
      <MenuTrigger className={cn(quietLook, "@max-[38rem]:w-full")} data-add={name}>
        <Plus aria-hidden size={16} strokeWidth={1.75} />{label}<ChevronDown aria-hidden size={16} strokeWidth={1.75} />
      </MenuTrigger>
      <MenuContent>
        {presets.map((p) => (
          <MenuItem key={p.id} onClick={() => onPick(p)} data-preset={p.id}>
            {dot && <span aria-hidden className="size-4 shrink-0 rounded-full border border-[var(--color-border)]" style={{ background: dot(p) }} />}
            {t.lang === "en" ? p.en : p.fr}
          </MenuItem>
        ))}
        {presets.length > 0 && <MenuSeparator />}
        <MenuItem onClick={() => onPick(null)} data-preset="blank"><Plus aria-hidden size={16} strokeWidth={1.75} />{blank}</MenuItem>
      </MenuContent>
    </Menu>
  );
}

/**
 * Finishes, or the values of one option: a colour, a name in both languages, what it adds to the
 * price, and, when the option is shown in the 3D studio, what the studio draws for it.
 */
export function ChoicesTable({ path, label, rows, onChange, error, colours, studio, presets = [], addLabel, min = 0, empty, guard }: {
  /** where the rows are in the product, for their messages: "finishes", "options.<key>.values" */
  path: string;
  label: string; rows: ChoiceDraft[]; onChange: Change<ChoiceDraft>; error: ErrorAt; colours: boolean;
  /** the option as the studio knows it: the list each value picks from */
  studio?: GroupRow;
  presets?: ChoiceRow[]; addLabel: string; min?: number; empty?: ReactNode;
  /** asked before a value goes, with what photos call it: "finish", or the option's key */
  guard?: { on: string; ask: Guard; prefix?: string };
}) {
  const t = useT();
  const set = (key: string, x: Partial<ChoiceDraft>) => onChange((now) => now.map((r) => (r.key === key ? { ...r, ...x } : r)));
  const nameOf = (r: ChoiceDraft, i: number) => (t.lang === "en" ? r.en.trim() || r.fr.trim() : r.fr.trim()) || t("Choix {n}", { n: i + 1 });
  const add = (row: ChoiceDraft) => { onChange((now) => [...now, row]); return row.key; };
  const left = presets.filter((p) => !rows.some((r) => r.id === p.id));
  return (
    <RowTable
      name={path === "finishes" ? "finishes" : "values"} label={label} rows={rows} onChange={onChange} min={min} empty={empty}
      onRemoving={guard && ((r, go) => guard.ask({ on: guard.on, v: r.key, name: `${guard.prefix ?? ""}${(t.lang === "en" ? r.en.trim() || r.fr.trim() : r.fr.trim()) || t("ce choix")}` }, go))}
      columns={[
        ...(colours ? [{ label: t("Couleur"), width: "3.75rem" }] : []),
        { label: t("Nom (français)"), width: "minmax(0,1fr)" }, { label: t("Nom (anglais)"), width: "minmax(0,1fr)" },
        ...(studio ? [{ label: t("Dans le studio 3D"), width: "minmax(0,1fr)" }] : []),
        { label: t("Supplément"), width: "7.5rem", align: "end" as const },
      ]}
      nameOf={nameOf} add={() => add(blankChoice())} addLabel={addLabel}
      addSlot={left.length ? (focusRow) => (
        <AddMenu name="choice" label={addLabel} presets={left} blank={t("Autre, à remplir")} dot={colours ? (p) => p.swatch : undefined} onPick={(p) => focusRow(add(p ? { ...p, key: newKey() } : blankChoice()))} />
      ) : undefined}
    >
      {(r, i) => {
        const at = studioValue(r);
        const known = studio?.values.findIndex((v) => studioValue(v) === at) ?? -1;
        return (
          <>
            {colours && <RowCell label={t("Couleur")} full>{(a) => <SwatchInput id={a.id} value={r.swatch} onChange={(swatch) => set(r.key, { swatch })} label={t("Couleur de {name}", { name: nameOf(r, i) })} />}</RowCell>}
            <RowCell label={t("Nom (français)")} error={error(`${path}.${r.key}.fr`)} full>{(a) => <input {...a} value={r.fr} className={input} onChange={(e) => set(r.key, { fr: e.target.value })} data-choice-fr />}</RowCell>
            <RowCell label={t("Nom (anglais)")} full>{(a) => <input {...a} lang="en" value={r.en} placeholder={r.fr} className={input} onChange={(e) => set(r.key, { en: e.target.value })} data-choice-en />}</RowCell>
            {studio && (
              <RowCell label={t("Dans le studio 3D")} full>
                {(a) => (
                  <select {...a} value={known} className={input} data-choice-studio onChange={(e) => set(r.key, { studio: studioValue(studio.values[Number(e.target.value)]) })}>
                    {/* a setting the list does not know is kept, and named as it is */}
                    {known < 0 && <option value={-1}>{at || t("À choisir")}</option>}
                    {studio.values.map((v, n) => <option key={v.id} value={n}>{t.lang === "en" ? v.en : v.fr}</option>)}
                  </select>
                )}
              </RowCell>
            )}
            <RowCell label={t("Supplément")} error={error(`${path}.${r.key}.delta`)} full>{(a) => <MoneyInput {...a} plus value={r.delta} placeholder="0" onChange={(delta) => set(r.key, { delta })} data-choice-delta="" />}</RowCell>
          </>
        );
      }}
    </RowTable>
  );
}
