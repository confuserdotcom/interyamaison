"use client";
import { useEffect, useRef, useState } from "react";
import { track } from "@vercel/analytics";
import { sendLead } from "@/app/[lang]/leads";
import { useCart } from "@/components/shop/cart";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import { DRESS_EVENT, WOOD_EVENT, START, WIDTHS, WIDTH_STEP, type Wall, mirrorShapes, panels, readShape, readWood, wallText, wallWords, withWork, woods, works } from "@/lib/boiserie";
import type { Locale } from "@/lib/site";
import { ShapeIcon, WallScene } from "./WallScene";

const T = {
  fr: {
    work: "Ouvrage", panel: "Habillage", wood: "Teinte", mirror: "Miroir", width: "Largeur", light: "Lumière du mur",
    name: "Nom", phone: "Téléphone", send: "Recevoir mon prix", sending: "Envoi…", wa: "Ou sur WhatsApp",
    ok: "C’est reçu, avec votre mur tel que vous l’avez dessiné. L’atelier vous rappelle avec le prix.",
    bad: "Vérifiez votre nom et votre téléphone.", rate: "Trop de demandes d’un coup. Réessayez dans un moment, ou écrivez-nous sur WhatsApp.",
    note: "Sans engagement. Le prix dépend de votre mur, l’atelier le confirme avant de commencer.", again: "Changer mon mur", picture: "Votre mur : ",
  },
  en: {
    work: "Piece", panel: "Cladding", wood: "Finish", mirror: "Mirror", width: "Width", light: "Wall light",
    name: "Name", phone: "Phone", send: "Get my price", sending: "Sending…", wa: "Or on WhatsApp",
    ok: "We have it, with your wall just as you designed it. The atelier will call you back with the price.",
    bad: "Please check your name and phone number.", rate: "Too many requests at once. Try again in a moment, or write to us on WhatsApp.",
    note: "No commitment. The price depends on your wall; the atelier confirms it before starting.", again: "Change my wall", picture: "Your wall: ",
  },
};

/**
 * The wood wall, composed on the page: tap, and the wall changes. Then a name and a phone number, no
 * account, no 3D, no other page. The request reaches the atelier in words (lib/boiserie.ts, wallText).
 * Sent lit. When the wall is still off screen its light goes off, and comes on as the visitor
 * arrives; from then on the switch on the wall decides.
 */
export function Composer({ lang, whatsapp }: { lang: Locale; whatsapp: string | null }) {
  const t = T[lang], w = wallWords(lang);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  useEarlyTaps(root);
  const [wall, setWall] = useState<Wall>(START);
  const [lit, setLit] = useState(true);
  const [state, setState] = useState<"idle" | "busy" | "ok" | "bad" | "rate">("idle");
  const kept = useCart().filter((l) => l.slug?.startsWith("miroir")).map((l) => `${l.title} (${l.detail})`);
  const text = wallText(wall, lang, kept);
  const set = (part: Partial<Wall>) => { setWall((x) => ({ ...x, ...part })); if (state !== "busy") setState("idle"); };

  useEffect(() => {
    const el = stage.current;
    if (!el || el.getBoundingClientRect().top <= innerHeight) return;
    const id = requestAnimationFrame(() => setLit(false));
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); setLit(true); } }, { threshold: 0.55 });
    io.observe(el);
    return () => { cancelAnimationFrame(id); io.disconnect(); };
  }, []);

  // a mirror chosen in the shop arrives with its shape: from another page in the address, from this one as an event
  useEffect(() => {
    const dress = (shape: unknown) => { const mirror = readShape(shape); if (mirror) setWall((x) => ({ ...withWork(x, "entree"), mirror })); };
    dress(new URLSearchParams(location.search).get("miroir"));
    const on = (e: Event) => dress((e as CustomEvent).detail);
    const paint = (e: Event) => { const wood = readWood((e as CustomEvent).detail); if (wood) setWall((x) => ({ ...x, wood })); };
    addEventListener(DRESS_EVENT, on);
    addEventListener(WOOD_EVENT, paint);
    return () => { removeEventListener(DRESS_EVENT, on); removeEventListener(WOOD_EVENT, paint); };
  }, []);

  const pills = <K extends "work" | "panel" | "wood" | "mirror">(key: K, list: readonly Wall[K][], names: Record<string, string>, look: "text" | "wood" | "shape" = "text") => (
    <fieldset className={`cp-group cp-group--${key}`}>
      <legend>{t[key]}{look !== "text" && <b>{names[wall[key]]}</b>}</legend>
      <div className="cp-row">
        {list.map((v) => (
          <label key={v} className={`cp-pick cp-pick--${look}`} title={look === "text" ? undefined : names[v]}>
            <input type="radio" name={`cp-${key}`} value={v} checked={wall[key] === v} aria-label={names[v]}
              onChange={() => (key === "work" ? setWall((x) => withWork(x, v as Wall["work"])) : set({ [key]: v } as Partial<Wall>))} />
            <span data-wood={look === "wood" ? v : undefined}>{look === "shape" ? <ShapeIcon shape={v as Wall["mirror"]} /> : look === "text" ? names[v] : null}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
  const range = WIDTHS[wall.work];

  return (
    <div className="cp" ref={root} data-early="">
      <div className="cp-stage" ref={stage} data-lit={lit}>
        <div className="cp-picture" role="img" aria-label={t.picture + text.slice(text.indexOf(":") + 2)}><WallScene wall={wall} /></div>
        <button type="button" className="wall-switch" role="switch" aria-checked={lit} aria-label={t.light} onClick={() => setLit((on) => !on)}>
          <span className="wall-switch-key" aria-hidden="true" />
        </button>
      </div>
      <div className="cp-dock">
        <div className="cp-picks">
          {pills("work", works, w.works)}
          {pills("panel", panels, w.panels)}
          {pills("wood", woods, w.woods, "wood")}
          {wall.work === "entree" && pills("mirror", mirrorShapes, w.mirrors, "shape")}
          <label className="cp-group cp-width">
            <span className="cp-legend">{t.width}<b>{wall.width} cm</b></span>
            <input type="range" min={range.min} max={range.max} step={WIDTH_STEP} value={wall.width} onChange={(e) => set({ width: +e.target.value })} aria-valuetext={`${wall.width} cm`} />
          </label>
          <label className="cp-check"><input type="checkbox" checked={wall.unit} onChange={(e) => set({ unit: e.target.checked })} /><span>{w.unit[wall.work]}</span></label>
        </div>
        {state === "ok" ? (
          <div className="cp-done" role="status"><p>{t.ok}</p><button type="button" className="link link--tap" onClick={() => setState("idle")}>{t.again}</button></div>
        ) : (
          <form className="cp-form" onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setState("busy");
            const r = await sendLead({ kind: "contact", name: f.get("name"), phone: f.get("phone"), message: text, website: f.get("website") || undefined }).catch(() => ({ ok: false as const, rate: undefined }));
            if (r.ok) track("wood_wall_request", { work: wall.work, panel: wall.panel, wood: wall.wood });
            setState(r.ok ? "ok" : r.rate ? "rate" : "bad");
          }}>
            <label className="cp-field"><span>{t.name}</span><input name="name" autoComplete="name" required minLength={2} /></label>
            <label className="cp-field"><span>{t.phone}</span><input name="phone" type="tel" inputMode="tel" autoComplete="tel" required /></label>
            <input name="website" aria-label="website" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
            <button className="btn btn--primary" type="submit" disabled={state === "busy"}>{state === "busy" ? t.sending : t.send}</button>
            {(state === "bad" || state === "rate") && <p className="form-error" role="alert">{t[state]}</p>}
            <p className="cp-note">{t.note} {whatsapp && <a className="link" href={`${whatsapp}${encodeURIComponent(text)}`} onClick={() => track("wood_wall_whatsapp", { work: wall.work })}>{t.wa}</a>}</p>
          </form>
        )}
      </div>
    </div>
  );
}
