"use client";
import { Send } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert } from "../../../Alert";
import { sendTestEmail } from "./actions";

export function TestEmail() {
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [busy, start] = useTransition();
  return (
    <div className="stack-s">
      <div>
        <button type="button" className="btn btn-quiet btn-small" data-test-email disabled={busy} onClick={() => start(async () => setMsg(await sendTestEmail()))}>
          <Send aria-hidden="true" strokeWidth={1.75} />
          {busy ? "Envoi…" : "Envoyer un e-mail test"}
        </button>
      </div>
      {msg.ok && <Alert kind="ok">{msg.ok}</Alert>}
      {msg.error && <Alert kind="bad">{msg.error}</Alert>}
    </div>
  );
}
