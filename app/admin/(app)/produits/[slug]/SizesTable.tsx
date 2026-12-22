"use client";
import { useRef } from "react";
import { useT } from "@/app/admin/Providers";
import { MoneyInput, RowCell, RowTable, fieldLook, invalidLook } from "@/components/admin/ui";
import { cn } from "@/lib/admin/cn";
import { retitleSize } from "@/lib/admin/productRows";
import { type Change, type ErrorAt, type Guard, type SizeDraft, newKey } from "./draft";

const input = cn(fieldLook, invalidLook);

/** The sizes sold and their prices. A measure is typed once: "60x90" fills in the rest. */
export function SizesTable({ rows, onChange, error, guard }: { rows: SizeDraft[]; onChange: Change<SizeDraft>; error: ErrorAt; guard?: Guard }) {
  const t = useT();
  /** the size as it was when its field was entered: what followed the old measure follows the new one */
  const was = useRef("");
  const set = (key: string, x: Partial<SizeDraft>) => onChange((now) => now.map((r) => (r.key === key ? { ...r, ...x } : r)));
  const retitle = (key: string, typed: string) => {
    const before = was.current;
    if (typed !== before) onChange((now) => now.map((r) => (r.key === key ? { ...r, ...retitleSize({ ...r, fr: before }, typed) } : r)));
  };
  return (
    <RowTable
      name="sizes" label={t("Tailles")} rows={rows} onChange={onChange} min={1}
      onRemoving={guard && ((r, go) => guard({ on: "size", v: r.key, name: r.fr.trim() || t("cette taille") }, go))}
      columns={[
        { label: t("Taille"), width: "minmax(0,1.1fr)" }, { label: t("En anglais"), width: "minmax(0,1.1fr)" },
        { label: t("Détail (FR)"), width: "minmax(0,1.4fr)" }, { label: t("Détail (EN)"), width: "minmax(0,1.4fr)" },
        { label: t("Prix"), width: "7.5rem", align: "end" },
      ]}
      nameOf={(r, i) => r.fr.trim() || t("Taille {n}", { n: i + 1 })}
      add={() => { const key = newKey(); onChange((now) => [...now, { key, id: "", fr: "", en: "", price: "", dimsFr: "", dimsEn: "" }]); return key; }}
      addLabel={t("Ajouter une taille")}
    >
      {(r) => (
        <>
          <RowCell label={t("Taille")} error={error(`variants.${r.key}.fr`)}>
            {(a) => <input {...a} value={r.fr} placeholder="60 × 90" className={input} data-size-fr onFocus={() => { was.current = r.fr; }} onChange={(e) => set(r.key, { fr: e.target.value })} onBlur={(e) => retitle(r.key, e.currentTarget.value)} />}
          </RowCell>
          <RowCell label={t("En anglais")}>{(a) => <input {...a} lang="en" value={r.en} placeholder={r.fr} className={input} onChange={(e) => set(r.key, { en: e.target.value })} />}</RowCell>
          <RowCell label={t("Détail (FR)")}>{(a) => <input {...a} value={r.dimsFr} placeholder={r.fr} className={input} onChange={(e) => set(r.key, { dimsFr: e.target.value })} />}</RowCell>
          <RowCell label={t("Détail (EN)")}>{(a) => <input {...a} lang="en" value={r.dimsEn} placeholder={r.dimsFr || r.en || r.fr} className={input} onChange={(e) => set(r.key, { dimsEn: e.target.value })} />}</RowCell>
          <RowCell label={t("Prix")} error={error(`variants.${r.key}.price`)} full>{(a) => <MoneyInput {...a} value={r.price} onChange={(price) => set(r.key, { price })} data-size-price="" />}</RowCell>
        </>
      )}
    </RowTable>
  );
}
