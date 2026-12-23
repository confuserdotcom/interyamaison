"use client";
import { fr } from "@/lib/admin/i18n/core";
import { useT } from "@/app/admin/Providers";
import { useActionState } from "react";
import { FormSection, checkLook, legendLook, primaryLook } from "@/components/admin/ui";
import { ALERTS, type Alert as AlertKey } from "@/lib/push/alerts";
import { Alert } from "../../Alert";
import { type PushState, savePrefs } from "./actions";

const GROUPS = [fr("Demandes"), fr("Commandes"), fr("Résumés")] as const;

export function PrefsForm({ prefs, manager, owner }: { prefs: Record<AlertKey, boolean>; manager: boolean; owner: boolean }) {
  const t = useT();
  const [s, act, busy] = useActionState<PushState, FormData>(savePrefs, { seq: 0 });
  const shown = (Object.keys(ALERTS) as AlertKey[]).filter((k) => k === "assistant_cost" ? owner : manager || !["late_orders", "balance_due", "weekly_summary"].includes(k));
  return (
    <FormSection title={t("Ce que vous recevez")}>
      <form action={act} className="flex flex-col gap-4">
        <input type="hidden" name="seq" value={s.seq} />
        {GROUPS.map((g) => {
          const items = shown.filter((k) => ALERTS[k].group === g);
          return items.length ? (
            <fieldset key={g} className="flex flex-col gap-1">
              <legend className={legendLook}>{t(g)}</legend>
              {items.map((k) => (
                <label key={k} className={checkLook}>
                  <input type="checkbox" name={k} defaultChecked={prefs[k]} data-pref={k} />
                  <span>{t(ALERTS[k].label)}</span>
                </label>
              ))}
            </fieldset>
          ) : null;
        })}
        {/* hidden alerts keep their value for staff */}
        {(Object.keys(ALERTS) as AlertKey[]).filter((k) => !shown.includes(k) && prefs[k]).map((k) => <input key={k} type="hidden" name={k} value="on" />)}
        <div>
          <button className={primaryLook} disabled={busy} data-prefs-save>{t("Enregistrer")}</button>
        </div>
        {s.ok && <Alert kind="ok" key={s.seq}><span data-prefs-saved>{t("Enregistré.")}</span></Alert>}
        {s.error && <Alert kind="bad">{s.error}</Alert>}
      </form>
    </FormSection>
  );
}
