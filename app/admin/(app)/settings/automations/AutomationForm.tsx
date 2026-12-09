"use client";
import { useActionState } from "react";
import type { FormState } from "@/lib/auth/session";
import { AUTOMATIONS, type AutomationId } from "@/lib/automations/labels";
import { NumberField } from "@/components/admin/ui";
import { Alert } from "../../../Alert";
import { saveAutomation } from "./actions";

export function AutomationForm({ id, enabled, wait, version }: { id: AutomationId; enabled: boolean; wait: number; version: number }) {
  const [state, act, busy] = useActionState<FormState, FormData>(saveAutomation, {});
  const a = AUTOMATIONS[id];
  return (
    <form action={act} className="auto-form" data-automation={id}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <label className="check">
        <input type="checkbox" name="enabled" defaultChecked={enabled} data-auto-enabled />
        <span>Activée</span>
      </label>
      {a.unit && (
        <NumberField
          className="auto-wait"
          label={a.unit.label}
          unit={a.unit.suffix}
          name="wait"
          defaultValue={wait}
          min={a.unit.min}
          max={a.unit.max}
          required
          controlProps={{ "data-auto-wait": "" }}
        />
      )}
      <div>
        <button type="submit" className="btn btn-quiet btn-small" disabled={busy} data-auto-save>{busy ? "Enregistrement…" : "Enregistrer"}</button>
      </div>
      {state.ok && <Alert kind="ok">{state.ok}</Alert>}
      {state.error && <Alert kind="bad">{state.error}</Alert>}
    </form>
  );
}
