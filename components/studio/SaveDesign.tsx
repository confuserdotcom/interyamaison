"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { saveDesign, updateDesign } from "@/app/actions/design";
import { capture } from "@/lib/analytics/send";
import { type DesignDocument, toAddress } from "@/lib/design/document";
import { MINE_KEY, OPEN_KEY, parseMine, parseOpen, remember, resumeToken } from "@/lib/design/mine";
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
  // token: the link "Save again" saves over; address: what the link shows
  | { phase: "saved"; token: string; url: string; address: string }
  | { phase: "error"; error: keyof (typeof COPY)["fr"]["errors"] };

/**
 * "Save and share" (CON-19, ADR 0001): stores what is on screen and shows its private link,
 * to copy or to send on WhatsApp. The link opens the studio exactly as it was saved.
 * "Save again" saves over the same link (CON-60), when this browser made it: see lib/design/mine.ts.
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

  // Opened from a link this browser saved: show that link, and "Save again" saves over it. The
  // address settles a moment after the page loads, so each address is checked while idle; the
  // state is set during render (React's pattern for state derived from props), not in an effect.
  const opened = useSyncExternalStore(still, () => stored(sessionStorage, OPEN_KEY), () => null);
  const mine = useSyncExternalStore(still, () => stored(localStorage, MINE_KEY), () => null);
  const resumed = state.phase === "idle" ? resumeToken(parseOpen(opened), parseMine(mine), address) : null;
  if (resumed) setState({ phase: "saved", token: resumed, url: linkTo(lang, resumed), address });

  // once saved, move to the link so a screen reader and a phone both land on it
  const fresh = useRef(false);
  useEffect(() => {
    if (state.phase === "saved" && fresh.current) linkRef.current?.focus();
  }, [state.phase]);

  const save = async () => {
    if (state.phase === "busy") return;
    const over = state.phase === "saved" ? state.token : null;
    setState({ phase: "busy" });
    setCopied(false);
    try {
      let r = over ? await updateDesign(over, design) : await saveDesign(design);
      // the design behind the link is gone: a new link rather than an error
      if (!r.ok && r.error === "gone") r = await saveDesign(design);
      if (!r.ok) { setState({ phase: "error", error: r.error === "gone" ? "failed" : r.error }); return; }
      keep(r.token, address);
      fresh.current = true;
      setState({ phase: "saved", token: r.token, url: linkTo(lang, r.token), address });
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

const linkTo = (lang: Locale, token: string) => new URL(designPath(lang, token), window.location.origin).href;


/** storage is read once per render; nothing else writes it while the studio is open */
const still = () => () => {};
/** a raw value from browser storage; null when storage is off (private mode, blocked) */
function stored(store: Storage, key: string): string | null {
  try { return store.getItem(key); } catch { return null; }
}

/** this browser made this link, and this tab now shows it */
function keep(token: string, address: string) {
  try {
    localStorage.setItem(MINE_KEY, JSON.stringify(remember(parseMine(localStorage.getItem(MINE_KEY)), token)));
    sessionStorage.setItem(OPEN_KEY, JSON.stringify({ token, address }));
  } catch { /* storage off: this save worked, a later one makes a new link */ }
}
