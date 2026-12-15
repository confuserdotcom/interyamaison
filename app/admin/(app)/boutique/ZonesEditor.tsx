"use client";
import { useT } from "@/app/admin/Providers";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { FormField, checkLook, dangerLook, fieldLook, quietLook } from "@/components/admin/ui";
import type { Zone } from "@/lib/shop/settings";

/**
 * Delivery zones, one row of labelled fields per zone (CON-177), read on the server by
 * lib/admin/zonesForm.ts. A zone's code is never shown: an existing row sends it back hidden,
 * since orders keep it, and a new row gets one from its French name.
 */
type Row = { key: number; zone?: Zone };

export function ZonesEditor({ zones }: { zones: Zone[] }) {
  const t = useT();
  const [rows, setRows] = useState<Row[]>(() => zones.map((zone, key) => ({ key, zone })));
  const [next, setNext] = useState(zones.length);
  const add = () => { setRows((r) => [...r, { key: next }]); setNext((n) => n + 1); };
  return (
    <div className="flex flex-col gap-3" data-zones>
      <input type="hidden" name="zone_count" value={rows.length} />
      {rows.map(({ key, zone }, i) => {
        const p = `zone_${i}_`;
        return (
          <fieldset key={key} className="flex flex-col gap-3 rounded-lg border border-[var(--color-border)] p-3 sm:p-4" data-zone={zone?.id ?? "new"}>
            <legend className="sr-only">{t("Zone {n}", { n: i + 1 })}</legend>
            {zone && <input type="hidden" name={`${p}id`} value={zone.id} />}
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label={t("Nom (français)")}><input name={`${p}fr`} defaultValue={zone?.name.fr} required className={fieldLook} /></FormField>
              <FormField label={t("Nom (anglais)")}><input name={`${p}en`} defaultValue={zone && zone.name.en !== zone.name.fr ? zone.name.en : ""} className={fieldLook} /></FormField>
            </div>
            <div className="grid grid-cols-3 items-end gap-3">
              <FormField label={t("Prix (DH)")}><input name={`${p}price`} type="number" inputMode="numeric" min={0} step="any" defaultValue={zone?.price} required className={fieldLook} /></FormField>
              <FormField label={t("Jours min")}><input name={`${p}min`} type="number" inputMode="numeric" min={0} step={1} defaultValue={zone?.days[0]} className={fieldLook} /></FormField>
              <FormField label={t("Jours max")}><input name={`${p}max`} type="number" inputMode="numeric" min={0} step={1} defaultValue={zone?.days[1]} className={fieldLook} /></FormField>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className={checkLook}><input type="checkbox" name={`${p}hang`} defaultChecked={zone?.hanging} />{t("Pose par l’atelier comprise")}</label>
              <button
                type="button"
                className={`${dangerLook} min-w-11 md:min-w-9`}
                disabled={rows.length < 2}
                aria-label={t("Retirer la zone {name}", { name: zone?.name[t.lang] ?? i + 1 })}

                onClick={() => setRows((r) => r.filter((x) => x.key !== key))}
                data-remove-zone
              >
                <Trash2 aria-hidden="true" strokeWidth={1.75} size={16} />
                <span className="max-sm:sr-only">{t("Retirer")}</span>
              </button>
            </div>
          </fieldset>
        );
      })}
      <div>
        <button type="button" className={quietLook} onClick={add} data-add-zone>
          <Plus aria-hidden="true" strokeWidth={1.75} size={16} />
          {t("Ajouter une zone")}
        </button>
      </div>
    </div>
  );
}
