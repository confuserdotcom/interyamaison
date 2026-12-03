"use client";

import { useEffect, useRef, useState } from "react";
import { saveDesign } from "@/app/actions/design";
import { capture } from "@/lib/analytics/send";
import { type DesignDocument, toAddress } from "@/lib/design/document";
import { designPath, shareText, whatsappShare } from "@/lib/design/share";
import type { Locale } from "@/lib/site";

const COPY = {
  fr: {
    save: "Enregistrer et partager", saving: "Enregistrement…", again: "Enregistrer à nouveau",
    saved: "Composition enregistrée. Gardez ce lien pour la retrouver, ou envoyez-le.",
    stale: "Vous avez modifié la composition depuis : enregistrez à nouveau pour garder ces changements.",
    link: "Lien privé de votre composition", copy: "Copier le lien", copied: "Lien copié", whatsapp: "Envoyer par WhatsApp",
    privacy: "Toute personne qui a ce lien peut voir la composition.",
    ownImage: "Votre image reste sur cet appareil : elle n’est pas dans le lien.",
    errors: { invalid: "Cette composition ne peut pas être enregistrée.", rate: "Trop d’enregistrements depuis votre connexion. Réessayez dans une heure.", off: "L’enregistrement n’est pas disponible pour le moment. Le lien de la page garde votre composition.", failed: "L’enregistrement a échoué. Réessayez." },
  },
  en: {
    save: "Save and share", saving: "Saving…", again: "Save again",
    saved: "Design saved. Keep this link to come back to it, or send it.",
    stale: "You have changed the design since: save again to keep the changes.",
    link: "Private link to your design", copy: "Copy the link", copied: "Link copied", whatsapp: "Send on WhatsApp",
    privacy: "Anyone with this link can see the design.",
    ownImage: "Your picture stays on this device: it is not in the link.",
    errors: { invalid: "This design cannot be saved.", rate: "Too many saves from your connection. Try again in an hour.", off: "Saving is not available right now. The page’s own link keeps your design.", failed: "Saving failed. Please try again." },
  },
};

type State =
  | { phase: "idle" }
  | { phase: "busy" }
  | { phase: "saved"; url: string; address: string }
  | { phase: "error"; error: keyof (typeof COPY)["fr"]["errors"] };

/**
 * "Save and share" (CON-19, ADR 0001): stores what is on screen and shows its private link,
 * to copy or to send on WhatsApp. The link opens the studio exactly as it was saved.
 */
export function SaveDesign({ lang, design, title }: { lang: Locale; design: DesignDocument; title: string }) {
  const c = COPY[lang];
  const [state, setState] = useState<State>({ phase: "idle" });
  const [copied, setCopied] = useState(false);
  const linkRef = useRef<HTMLInputElement>(null);
  const address = toAddress(design);
  const stale = state.phase === "saved" && state.address !== address;
  // a picture kept only in this browser cannot travel in a link
  const localImage = design.items.some((i) => "image" in i.piece && i.piece.image === "session");

  // once saved, move to the link so a screen reader and a phone both land on it
  useEffect(() => {
    if (state.phase === "saved") linkRef.current?.focus();
  }, [state.phase]);

  const save = async () => {
    if (state.phase === "busy") return;
    setState({ phase: "busy" });
    setCopied(false);
    try {
      const r = await saveDesign(design);
      if (!r.ok) { setState({ phase: "error", error: r.error }); return; }
      setState({ phase: "saved", url: new URL(designPath(lang, r.token), window.location.origin).href, address });
      capture({ name: "design_saved", props: { type: design.items[0].piece.kind } });
    } catch {
      setState({ phase: "error", error: "failed" });
    }
  };

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // no clipboard (an old browser, or not allowed): select the link so the visitor can copy it
      linkRef.current?.select();
    }
  };

  return (
    <div className="studio-save" data-save={state.phase}>
      {(state.phase !== "saved" || stale) && (
        <button type="button" className="btn btn--secondary" disabled={state.phase === "busy"} onClick={save}>
          {state.phase === "busy" ? c.saving : stale ? c.again : c.save}
        </button>
      )}
      {state.phase === "error" && <p className="form-error" role="alert">{c.errors[state.error]}</p>}
      {state.phase === "saved" && (
        <div className="studio-save-link" role="status">
          <p className="studio-note">{stale ? c.stale : c.saved}</p>
          <label>
            <span>{c.link}</span>
            <input ref={linkRef} type="url" readOnly value={state.url} onFocus={(e) => e.currentTarget.select()} data-design-link
              // the panel is the order form: Enter in this field must not order the piece
              onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
          </label>
          <div className="studio-save-actions">
            <button type="button" className="btn btn--primary" onClick={() => copy(state.url)}>{copied ? c.copied : c.copy}</button>
            <a className="link link--tap" href={whatsappShare(shareText(lang, title, state.url))} target="_blank" rel="noopener">{c.whatsapp}</a>
          </div>
          <span className="sr-only" aria-live="polite">{copied ? c.copied : ""}</span>
          <p className="studio-note">{c.privacy}{localImage ? ` ${c.ownImage}` : ""}</p>
        </div>
      )}
    </div>
  );
}
