"use client";
import { useRef, useState } from "react";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import { sendLead } from "@/app/[lang]/leads";
import type { Locale } from "@/lib/site";

const T = {
  fr: { name: "Nom", phone: "Téléphone", message: "Votre projet : la pièce, le mur, une idée…", send: "Envoyer la demande", sending: "Envoi…", ok: "Merci, c’est reçu. On vous répond sur WhatsApp ou par téléphone.", bad: "Vérifiez votre nom et votre numéro.", rate: "Trop de tentatives, réessayez dans une heure.", wa: "Ou directement sur WhatsApp" },
  en: { name: "Name", phone: "Phone", message: "Your project: the room, the wall, an idea…", send: "Send request", sending: "Sending…", ok: "Thank you, we got it. We’ll reply on WhatsApp or by phone.", bad: "Please check your name and number.", rate: "Too many attempts, try again in an hour.", wa: "Or straight on WhatsApp" },
};

/** the short contact form: three fields, stored for the atelier, never a mail app */
export function LeadForm({ lang, whatsapp, kind = "contact", upload, analysis, messageLabel, about }: {
  lang: Locale; whatsapp: string | null; kind?: "contact" | "photo"; upload?: string; analysis?: Record<string, unknown>; messageLabel?: string;
  /** what the request is for, written above the client's own words */
  about?: string;
}) {
  const t = T[lang];
  const form = useRef<HTMLFormElement>(null);
  useEarlyTaps(form);
  const [state, setState] = useState<"idle" | "busy" | "ok" | "bad" | "rate">("idle");
  return state === "ok" ? (
    <p className="lead-ok" role="status">{t.ok}</p>
  ) : (
    <form
      ref={form} data-early="" className="lead-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setState("busy");
        const r = await sendLead({
          kind, name: f.get("name"), phone: f.get("phone"), message: [about, f.get("message")].filter(Boolean).join("\n\n") || undefined, upload, analysis, website: f.get("website") || undefined,
        }).catch(() => ({ ok: false as const, rate: undefined }));
        setState(r.ok ? "ok" : r.rate ? "rate" : "bad");
      }}
    >
      <div className="line-fields">
        <label className="line-field"><span>{t.name}</span><input name="name" autoComplete="name" required minLength={2} /></label>
        <label className="line-field"><span>{t.phone}</span><input name="phone" type="tel" autoComplete="tel" inputMode="tel" required /></label>
      </div>
      <label className="line-field"><span>{messageLabel ?? t.message}</span><textarea name="message" rows={3} /></label>
      <input name="website" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
      {state === "bad" && <p className="form-error" role="alert">{t.bad}</p>}
      {state === "rate" && <p className="form-error" role="alert">{t.rate}</p>}
      <div className="lead-actions">
        <button className="btn btn--primary" type="submit" disabled={state === "busy"}>
          {state === "busy" ? t.sending : t.send}
        </button>
        {whatsapp && <a className="link" href={whatsapp}>{t.wa}</a>}
      </div>
    </form>
  );
}
