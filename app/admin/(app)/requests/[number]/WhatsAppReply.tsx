"use client";
import { useT } from "@/app/admin/Providers";
import { keepTyped } from "@/lib/admin/forms";
import { MessageCircle } from "lucide-react";
import { useActionState, useEffect, useRef } from "react";
import type { FormState } from "@/lib/auth/session";
import { Alert } from "../../../Alert";
import { replyOnWhatsApp } from "../whatsappActions";

/** while the client's last message is under 24 h old, the team answers from here, free */
export function WhatsAppReply({ request, until, hours }: { request: string; until: string; hours: number }) {
  const t = useT();
  const [state, act, busy] = useActionState<FormState, FormData>(replyOnWhatsApp, {});
  // a sent message empties the box; a refused one stays, to send again
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (state.ok && box.current) box.current.value = ""; }, [state]);
  return (
    <section className="card stack" aria-labelledby="h-wa" data-wa-reply>
      <h2 id="h-wa">{t("Répondre sur WhatsApp")}</h2>
      <p className="meta" data-wa-window={until}>{t("Gratuit encore {hours} h : le client a écrit en dernier. Le message part du numéro de l'atelier.", { hours })}</p>

      <form onReset={keepTyped} action={act} className="stack">
        <input type="hidden" name="request" value={request} />
        <label className="field"><span>{t("Message")}</span><textarea ref={box} name="text" rows={4} maxLength={4000} required data-wa-reply-text /></label>
        <div><button className="btn btn-wa" disabled={busy} data-wa-reply-send data-agent-confirm><MessageCircle aria-hidden="true" strokeWidth={1.75} />{busy ? t("Envoi…") : t("Envoyer")}</button></div>
        {state.ok && <Alert kind="ok">{state.ok}</Alert>}
        {state.error && <Alert kind="bad">{state.error}</Alert>}
      </form>
    </section>
  );
}
