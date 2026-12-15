"use client";
import { useT } from "@/app/admin/Providers";
import { Send } from "lucide-react";
import { useState, useTransition } from "react";
import { quietLook } from "@/components/admin/ui";
import { Alert } from "../../../Alert";
import { sendTestEmail } from "./actions";

export function TestEmail() {
  const t = useT();
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [busy, start] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      <div>
        <button type="button" className={quietLook} data-test-email disabled={busy} onClick={() => start(async () => setMsg(await sendTestEmail()))}>
          <Send aria-hidden="true" strokeWidth={1.75} size={16} />
          {busy ? t("Envoi…") : t("Envoyer un e-mail test")}
        </button>
      </div>
      {msg.ok && <Alert kind="ok">{msg.ok}</Alert>}
      {msg.error && <Alert kind="bad">{msg.error}</Alert>}
    </div>
  );
}
