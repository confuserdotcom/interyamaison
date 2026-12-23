"use client";
import { useT } from "@/app/admin/Providers";
import { useActionState } from "react";
import type { FormState } from "@/lib/auth/session";
import { AUTOMATIONS, type AutomationId } from "@/lib/automations/labels";
import { NumberField, checkLook, quietLook } from "@/components/admin/ui";
import { Alert } from "../../../Alert";
import { saveAutomation } from "./actions";

export function AutomationForm({ id, enabled, wait, version }: { id: AutomationId; enabled: boolean; wait: number; version: number }) {
  const t = useT();
  const [state, act, busy] = useActionState<FormState, FormData>(saveAutomation, {});
  const a = AUTOMATIONS[id];
  return (
    <form action={act} className="flex flex-wrap items-end gap-x-5 gap-y-2" data-automation={id}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <label className={`${checkLook} self-end`}>
        <input type="checkbox" name="enabled" defaultChecked={enabled} data-auto-enabled />
        <span>{t("Activée")}</span>
      </label>
      {a.unit && (
        <NumberField
          // room for two digits beside "heures" and both buttons: narrower, the number had none (CON-324)
          className="w-48"
          label={t(a.unit.label)}
          unit={t(a.unit.suffix)}
          name="wait"
          defaultValue={wait}
          min={a.unit.min}
          max={a.unit.max}
          required
          controlProps={{ "data-auto-wait": "" }}
        />
      )}
      <div>
        <button type="submit" className={quietLook} disabled={busy} data-auto-save>{busy ? t("Enregistrement…") : t("Enregistrer")}</button>
      </div>
      {state.ok && <Alert kind="ok">{state.ok}</Alert>}
      {state.error && <Alert kind="bad">{state.error}</Alert>}
    </form>
  );
}
