"use client";
import { useT } from "@/app/admin/Providers";
import { useState, useTransition } from "react";
import { checkLook, dangerLook, fieldLook, legendLook, primaryLook, quietLook } from "@/components/admin/ui";
import { cn } from "@/lib/admin/cn";
import { DEMO_ENDS, type DemoEnd } from "@/lib/demo/end";
import { Alert } from "../../../Alert";
import { Field } from "../../../Field";
import { type DemoMsg, loadDemoAction, purgeDemoAction, setDemoEndAction } from "./actions";

/**
 * Load the practice week with the moment it ends (CON-310 step 5), move that moment, or end it now.
 * Ending now still asks to type SUPPRIMER, so it never goes by a slip.
 */
export function DemoPanel({ loaded, ends }: { loaded: boolean; ends: string | null }) {
  const t = useT();
  const [msg, setMsg] = useState<DemoMsg>({});
  const [confirm, setConfirm] = useState("");
  const [end, setEnd] = useState<DemoEnd>("tonight");
  const [busy, start] = useTransition();
  const words: Record<DemoEnd, string> = {
    tonight: t("Ce soir, à 23 h"), tomorrow: t("Demain soir, à 23 h"), days3: t("Dans 3 jours, à 23 h"), days7: t("Dans 7 jours, à 23 h"),
  };
  const choices = (name: string) => (
    <fieldset className="flex min-w-0 flex-col" data-demo-end-choice>
      <legend className={legendLook}>{loaded ? t("Changer la fin") : t("La démo s'efface toute seule…")}</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-x-3">
        {DEMO_ENDS.map((k) => (
          <label key={k} className={cn(checkLook, "-ms-2")}>
            <input type="radio" name={name} value={k} checked={end === k} onChange={() => setEnd(k)} data-demo-end={k} />{words[k]}
          </label>
        ))}
      </div>
    </fieldset>
  );
  return (
    <div className="flex flex-col gap-5">
      {!loaded ? (
        <div className="flex flex-col gap-4">
          {choices("demo-end")}
          <div>
            <button
              type="button" className={primaryLook} disabled={busy} data-demo-load
              onClick={() => start(async () => { setMsg({}); setMsg(await loadDemoAction(end)); })}
            >
              {busy ? t("Chargement… (une minute)") : t("Charger la démo")}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3">
            {choices("demo-move")}
            <div>
              <button
                type="button" className={quietLook} disabled={busy} data-demo-move
                onClick={() => start(async () => { setMsg({}); setMsg(await setDemoEndAction(end)); })}
              >
                {ends ? t("Changer la fin") : t("Enregistrer la fin")}
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-3 border-t border-[var(--color-border)] pt-4">
            <Field id="demo-confirm" label={t("Pour la terminer maintenant, écrivez SUPPRIMER")}>
              {(a) => (
                <input
                  {...a} value={confirm} onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="off" autoCapitalize="characters" data-demo-confirm className={fieldLook}
                />
              )}
            </Field>
            <div>
              <button
                type="button" className={dangerLook} disabled={busy || confirm.trim().toUpperCase() !== "SUPPRIMER"} data-demo-purge
                onClick={() => start(async () => { setMsg({}); setMsg(await purgeDemoAction(confirm)); setConfirm(""); })}
              >
                {busy ? t("Suppression…") : t("Terminer la démo maintenant")}
              </button>
            </div>
          </div>
        </>
      )}
      {msg.ok && <Alert kind="ok">{msg.ok}</Alert>}
      {msg.error && <Alert kind="bad">{msg.error}</Alert>}
    </div>
  );
}
