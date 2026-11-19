"use client";
import { useState, useTransition } from "react";
import { Alert } from "../../../Alert";
import { type DemoMsg, loadDemoAction, purgeDemoAction } from "./actions";

/** load the demo, or remove it (typing SUPPRIMER, so it never goes by a slip) */
export function DemoPanel({ loaded }: { loaded: boolean }) {
  const [msg, setMsg] = useState<DemoMsg>({});
  const [confirm, setConfirm] = useState("");
  const [busy, start] = useTransition();
  return (
    <div className="stack">
      {!loaded ? (
        <div>
          <button type="button" className="btn" disabled={busy} data-demo-load
            onClick={() => start(async () => { setMsg({}); setMsg(await loadDemoAction()); })}>
            {busy ? "Chargement… (une minute)" : "Charger la démo"}
          </button>
        </div>
      ) : (
        <div className="stack-s">
          <label htmlFor="demo-confirm">Pour tout supprimer, écrivez SUPPRIMER</label>
          <input id="demo-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" autoCapitalize="characters" data-demo-confirm />
          <div>
            <button type="button" className="btn btn-danger" disabled={busy || confirm.trim().toUpperCase() !== "SUPPRIMER"} data-demo-purge
              onClick={() => start(async () => { setMsg({}); setMsg(await purgeDemoAction(confirm)); setConfirm(""); })}>
              {busy ? "Suppression…" : "Supprimer toutes les données de démo"}
            </button>
          </div>
        </div>
      )}
      {msg.ok && <Alert kind="ok">{msg.ok}</Alert>}
      {msg.error && <Alert kind="bad">{msg.error}</Alert>}
    </div>
  );
}
