"use client";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { sendLead } from "@/app/[lang]/leads";
import type { Locale } from "@/lib/site";

const T = {
  fr: { name: "Nom", phone: "Téléphone", message: "Votre projet : la pièce, le mur, une idée…", send: "Envoyer la demande", sending: "Envoi…", ok: "Merci, c’est reçu. On vous répond sur WhatsApp ou par téléphone.", bad: "Vérifiez votre nom et votre numéro.", wa: "Ou directement sur WhatsApp" },
  en: { name: "Name", phone: "Phone", message: "Your project: the room, the wall, an idea…", send: "Send request", sending: "Sending…", ok: "Thank you, we got it. We’ll reply on WhatsApp or by phone.", bad: "Please check your name and number.", wa: "Or straight on WhatsApp" },
};

/** the short contact form: three fields, stored for the atelier, never a mail app */
export function LeadForm({ lang, whatsapp, kind = "contact", upload, analysis, messageLabel }: {
  lang: Locale; whatsapp: string | null; kind?: "contact" | "photo"; upload?: string; analysis?: Record<string, unknown>; messageLabel?: string;
}) {
  const t = T[lang];
  const [state, setState] = useState<"idle" | "busy" | "ok" | "bad">("idle");
  return state === "ok" ? (
    <p className="lead-ok" role="status">{t.ok}</p>
  ) : (
    <form
      className="lead-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setState("busy");
        const r = await sendLead({
          kind, name: f.get("name"), phone: f.get("phone"), message: f.get("message") || undefined, upload, analysis, website: f.get("website") || undefined,
        }).catch(() => ({ ok: false as const }));
        setState(r.ok ? "ok" : "bad");
      }}
    >
      <div className="line-fields">
        <label className="line-field"><span>{t.name}</span><input name="name" autoComplete="name" required minLength={2} /></label>
        <label className="line-field"><span>{t.phone}</span><input name="phone" type="tel" autoComplete="tel" inputMode="tel" required /></label>
      </div>
      <label className="line-field"><span>{messageLabel ?? t.message}</span><textarea name="message" rows={3} /></label>
      <input name="website" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
      {state === "bad" && <p className="form-error" role="alert">{t.bad}</p>}
      <div className="lead-actions">
        <button className="arrow-link as-button" disabled={state === "busy"}>
          <span>{state === "busy" ? t.sending : t.send}</span><ArrowRight aria-hidden="true" strokeWidth={1.25} />
        </button>
        {whatsapp && <a className="quiet-link" href={whatsapp}>{t.wa}</a>}
      </div>
    </form>
  );
}
