"use client";
import { useActionState } from "react";
import { ALERTS, type Alert } from "@/lib/push/alerts";
import { type PushState, savePrefs } from "./actions";

const GROUPS = ["Demandes", "Commandes", "Résumés"] as const;

export function PrefsForm({ prefs, manager }: { prefs: Record<Alert, boolean>; manager: boolean }) {
  const [s, act, busy] = useActionState<PushState, FormData>(savePrefs, { seq: 0 });
  const shown = (Object.keys(ALERTS) as Alert[]).filter((k) => manager || !["late_orders", "balance_due", "weekly_summary"].includes(k));
  return (
    <form action={act} className="card prefs">
      <input type="hidden" name="seq" value={s.seq} />
      {GROUPS.map((g) => {
        const items = shown.filter((k) => ALERTS[k].group === g);
        return items.length ? (
          <fieldset key={g}>
            <legend>{g}</legend>
            {items.map((k) => (
              <label key={k} className="check-row">
                <input type="checkbox" name={k} defaultChecked={prefs[k]} data-pref={k} />
                <span>{ALERTS[k].label}</span>
              </label>
            ))}
          </fieldset>
        ) : null;
      })}
      {/* hidden alerts keep their value for staff */}
      {(Object.keys(ALERTS) as Alert[]).filter((k) => !shown.includes(k) && prefs[k]).map((k) => <input key={k} type="hidden" name={k} value="on" />)}
      <button className="btn" disabled={busy} data-prefs-save>Enregistrer</button>
      {s.ok && <p className="alert alert-good" data-prefs-saved key={s.seq}>Enregistré.</p>}
      {s.error && <p className="alert alert-bad" role="alert">{s.error}</p>}
    </form>
  );
}
