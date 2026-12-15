"use client";
import { useT } from "@/app/admin/Providers";
import { Play } from "lucide-react";
import { useState, useTransition } from "react";
import { quietLook } from "@/components/admin/ui";
import { Alert } from "../../../Alert";
import { runAutomationsNow } from "./actions";

export function RunNow({ disabled }: { disabled: boolean }) {
  const t = useT();
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [busy, start] = useTransition();
  return (
    <div className="stack-s flex flex-col gap-2">
      <div>
        <button type="button" className={quietLook} data-run-now disabled={busy || disabled} onClick={() => start(async () => setMsg(await runAutomationsNow()))}>
          <Play aria-hidden="true" strokeWidth={1.75} size={16} />
          {busy ? t("Envoi…") : t("Envoyer maintenant ce qui est dû")}
        </button>
      </div>
      {msg.ok && <Alert kind="ok">{msg.ok}</Alert>}
      {msg.error && <Alert kind="bad">{msg.error}</Alert>}
    </div>
  );
}
