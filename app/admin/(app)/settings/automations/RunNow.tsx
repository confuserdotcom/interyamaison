"use client";
import { Play } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert } from "../../../Alert";
import { runAutomationsNow } from "./actions";

export function RunNow({ disabled }: { disabled: boolean }) {
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [busy, start] = useTransition();
  return (
    <div className="stack-s">
      <div>
        <button type="button" className="btn btn-quiet btn-small" data-run-now disabled={busy || disabled} onClick={() => start(async () => setMsg(await runAutomationsNow()))}>
          <Play aria-hidden="true" strokeWidth={1.75} />
          {busy ? "Envoi…" : "Envoyer maintenant ce qui est dû"}
        </button>
      </div>
      {msg.ok && <Alert kind="ok">{msg.ok}</Alert>}
      {msg.error && <Alert kind="bad">{msg.error}</Alert>}
    </div>
  );
}
