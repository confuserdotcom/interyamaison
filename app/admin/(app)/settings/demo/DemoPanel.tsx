"use client";
import { useT } from "@/app/admin/Providers";
import { useState, useTransition } from "react";
import { dangerLook, fieldLook, primaryLook } from "@/components/admin/ui";
import { Alert } from "../../../Alert";
import { Field } from "../../../Field";
import { type DemoMsg, loadDemoAction, purgeDemoAction } from "./actions";

/** load the demo, or remove it (typing SUPPRIMER, so it never goes by a slip) */
export function DemoPanel({ loaded }: { loaded: boolean }) {
  const t = useT();
  const [msg, setMsg] = useState<DemoMsg>({});
  const [confirm, setConfirm] = useState("");
  const [busy, start] = useTransition();
  return (
    <div className="flex flex-col gap-4">
      {!loaded ? (
        <div>
          <button
            type="button"
            className={primaryLook}
            disabled={busy}
            data-demo-load
            onClick={() => start(async () => { setMsg({}); setMsg(await loadDemoAction()); })}
          >
            {busy ? t("Chargement… (une minute)") : t("Charger la démo")}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Field id="demo-confirm" label={t("Pour tout supprimer, écrivez SUPPRIMER")}>
            {(a) => (
              <input
                {...a}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                data-demo-confirm
                className={fieldLook}
              />
            )}
          </Field>
          <div>
            <button
              type="button"
              className={dangerLook}
              disabled={busy || confirm.trim().toUpperCase() !== "SUPPRIMER"}
              data-demo-purge
              onClick={() => start(async () => { setMsg({}); setMsg(await purgeDemoAction(confirm)); setConfirm(""); })}
            >
              {busy ? t("Suppression…") : t("Supprimer toutes les données de démo")}
            </button>
          </div>
        </div>
      )}
      {msg.ok && <Alert kind="ok">{msg.ok}</Alert>}
      {msg.error && <Alert kind="bad">{msg.error}</Alert>}
    </div>
  );
}
