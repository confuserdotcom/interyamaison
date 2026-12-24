"use client";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { track } from "@vercel/analytics";
import { sendLead } from "@/app/[lang]/leads";
import { useCart } from "@/components/shop/cart";
import Link from "@/components/site/Link";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import {
  DRESS_EVENT, STEP, WALL_EVENT, WOOD_EVENT, WORKS, type Key, type Wall, type WallOff,
  choose, families, familyOf, finishPaint, finishes, fittings, lights, mirrorShapes, movedWords, offered, opens, readPick, readShape, readWood, startWall, studioUrl, wallText, wallWords, why, whyWords,
} from "@/lib/boiserie";
import { layout } from "@/lib/boiserie/layout";
import type { Locale } from "@/lib/site";
import { ShapeIcon, WallScene } from "./WallScene";

const tabs = ["work", "style", "material", "storage", "size"] as const;
type Tab = (typeof tabs)[number];

const T = {
  fr: {
    tabs: { work: "Ouvrage", style: "Style", material: "Matière", storage: "Rangements", size: "Mesures et lumière" }, choices: "Votre projet en cinq étapes",
    work: "Ouvrage", room: "Pièce", panel: "Style", material: "Matière", wood: "Finition", core: "Cœur du panneau", storage: "Rangements", opening: "Ouverture", mirror: "Miroir", width: "Largeur", height: "Hauteur", led: "LED",
    light: "Lumière du mur", all: "Tout ouvrir", none: "Tout fermer", next: "Ensuite : ", studio: "Voir ce panneau en 3D",
    name: "Nom", phone: "Téléphone", send: "Recevoir mon prix", sending: "Envoi…", wa: "Ou sur WhatsApp",
    ok: "C’est reçu, avec votre projet tel que vous l’avez dessiné. L’atelier vous rappelle avec le prix.",
    bad: "Vérifiez votre nom et votre téléphone.", rate: "Trop de demandes d’un coup. Réessayez dans un moment, ou écrivez-nous sur WhatsApp.",
    note: "Sans engagement. L’atelier confirme la teinte, les mesures et le prix avant de commencer.", again: "Changer mon projet", picture: "Votre projet : ",
  },
  en: {
    tabs: { work: "Piece", style: "Style", material: "Material", storage: "Storage", size: "Size and light" }, choices: "Your project in five steps",
    work: "Piece", room: "Room", panel: "Style", material: "Material", wood: "Finish", core: "Panel core", storage: "Storage", opening: "Opening", mirror: "Mirror", width: "Width", height: "Height", led: "LED",
    light: "Wall light", all: "Open everything", none: "Close everything", next: "Next: ", studio: "See this panel in 3D",
    name: "Name", phone: "Phone", send: "Get my price", sending: "Sending…", wa: "Or on WhatsApp",
    ok: "We have it, with your project just as you designed it. The atelier will call you back with the price.",
    bad: "Please check your name and phone number.", rate: "Too many requests at once. Try again in a moment, or write to us on WhatsApp.",
    note: "No commitment. The atelier confirms the finish, the measurements and the price before starting.", again: "Change my project", picture: "Your project: ",
  },
};

const calm = (): ScrollBehavior => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

/**
 * A wall or a piece of furniture in wood, composed on the page: tap, and the drawing changes; tap a door,
 * and it opens. Then a name and a phone number, no account, no other page. The request reaches the atelier
 * in words (lib/boiserie/text.ts). What cannot be made is greyed with its reason (lib/boiserie/rules.ts).
 * Sent lit. When the wall is still off screen its light goes off, and comes on as the visitor
 * arrives; from then on the switch on the wall decides.
 */
export function Composer({ lang, whatsapp, off }: { lang: Locale; whatsapp: string | null; off: WallOff }) {
  const t = T[lang], w = wallWords(lang);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  useEarlyTaps(root);
  const [{ wall, moved }, setChosen] = useState<{ wall: Wall; moved: Key[] }>(() => ({ wall: startWall(off), moved: [] }));
  const [tab, setTab] = useState<Tab>("work");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [lit, setLit] = useState(true);
  const [state, setState] = useState<"idle" | "busy" | "ok" | "bad" | "rate">("idle");
  const kept = useCart().filter((l) => l.slug?.startsWith("miroir")).map((l) => `${l.title} (${l.detail})`);
  const text = wallText(wall, lang, kept);
  const plan = useMemo(() => layout(wall), [wall]);
  const studio = studioUrl(wall, lang);
  const set = (part: Partial<Wall>) => {
    setChosen((x) => choose(x.wall, part, off));
    // other doors than before: they start closed
    if ("work" in part || "storage" in part || "unit" in part) setOpen(new Set());
    if (state !== "busy") setState("idle");
  };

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
    const take = (part: Partial<Wall>) => setChosen((x) => ({ wall: choose(x.wall, part, off).wall, moved: [] }));
    const dress = (shape: unknown) => { const mirror = readShape(shape); if (mirror) take({ work: "entree", mirror }); };
    dress(new URLSearchParams(location.search).get("miroir"));
    const on = (e: Event) => dress((e as CustomEvent).detail);
    const paint = (e: Event) => { const wood = readWood((e as CustomEvent).detail); if (wood) take({ wood }); };
    addEventListener(DRESS_EVENT, on);
    const pickWall = (e: Event) => { const p = readPick((e as CustomEvent).detail); take(p); setOpen(new Set()); setTab(p.work ? "work" : "style"); };
    addEventListener(WOOD_EVENT, paint);
    addEventListener(WALL_EVENT, pickWall);
    return () => { removeEventListener(DRESS_EVENT, on); removeEventListener(WOOD_EVENT, paint); removeEventListener(WALL_EVENT, pickWall); };
  }, [off]);

  /** one choice among several; `many` for those that add up */
  const pick = <K extends Key>(key: K, list: readonly (Wall[K] extends readonly (infer V)[] ? V : Wall[K])[], names: Record<string, string>, { look = "text", many = false, legend = true }: { look?: "text" | "wood" | "shape"; many?: boolean; legend?: boolean } = {}) => {
    const now = wall[key] as string | readonly string[];
    const has = (v: string) => (many ? now.includes(v) : now === v);
    const items = (list as readonly string[]).map((v) => ({ v, no: why(wall, key, v as never) }));
    const reasons = [...new Set(items.flatMap((x) => (x.no ? [whyWords(x.no, lang)] : [])))];
    return (
      <fieldset className={`cp-group cp-group--${key}`}>
        <legend className={legend ? undefined : "sr-only"}>{t[key as keyof typeof T.fr] as string}{look !== "text" && <b>{names[now as string]}</b>}</legend>
        <div className="cp-row">
          {items.map(({ v, no }) => (
            <label key={v} className={`cp-pick cp-pick--${look}`} data-no={no ? "" : undefined} title={no ? whyWords(no, lang) : look === "text" ? undefined : names[v]}>
              <input
                type={many ? "checkbox" : "radio"} name={`cp-${key}`} value={v} checked={has(v)} disabled={!!no && !has(v)} aria-label={names[v]}
                onChange={() => set({ [key]: many ? (has(v) ? (now as string[]).filter((x) => x !== v) : [...now, v]) : v } as Partial<Wall>)}
              />
              <span style={look === "wood" ? ({ background: finishPaint(v as Wall["wood"], true), backgroundSize: "cover" } as CSSProperties) : undefined}>
                {look === "shape" ? <ShapeIcon shape={v as Wall["mirror"]} /> : look === "text" ? names[v] : null}
              </span>
            </label>
          ))}
        </div>
        {reasons.length > 0 && <p className="cp-why">{reasons.join(" ")}</p>}
      </fieldset>
    );
  };
  const slider = (key: "width" | "height") => {
    const r = WORKS[wall.work][key];
    return (
      <label className={`cp-group cp-size cp-${key}`}>
        <span className="cp-legend">{t[key]}<b>{wall[key]} cm</b></span>
        <input type="range" min={r.min} max={r.max} step={STEP} value={wall[key]} onChange={(e) => set({ [key]: +e.target.value })} aria-valuetext={`${wall[key]} cm`} />
      </label>
    );
  };

  const colours = finishes(wall, off);
  const next = tabs[tabs.indexOf(tab) + 1];
  const said = movedWords(wall, moved, lang);
  const anyOpen = open.size > 0;
  const go = (to: Tab, focus = false) => {
    setTab(to);
    requestAnimationFrame(() => {
      const list = root.current?.querySelector<HTMLElement>(".cp-tabs"), button = list?.querySelector<HTMLElement>(`#cp-tab-${to}`);
      if (!list || !button) return;
      if (focus) button.focus({ preventScroll: true });
      list.scrollTo({ left: button.offsetLeft - (list.clientWidth - button.offsetWidth) / 2, behavior: calm() });
      // the sheet has scrolled under the wall, or off the screen: bring its top back in sight
      const wallFoot = getComputedStyle(stage.current!).position === "sticky" ? stage.current!.getBoundingClientRect().bottom : 80;
      const hidden = wallFoot - list.getBoundingClientRect().top;
      if (hidden > 0) scrollBy({ top: -hidden - 8, behavior: calm() });
    });
  };

  return (
    <div className="cp" ref={root} data-early="">
      <div className="cp-stage" ref={stage} data-lit={lit}>
        <div className="cp-picture" role="group" aria-label={t.picture + text.slice(text.indexOf(":") + 1).trim()}>
          <WallScene wall={wall} plan={plan} open={open} lang={lang} onToggle={(id) => setOpen((o) => { const n = new Set(o); if (!n.delete(id)) n.add(id); return n; })} />
        </div>
        <button type="button" className="wall-switch" role="switch" aria-checked={lit} aria-label={t.light} onClick={() => setLit((on) => !on)}>
          <span className="wall-switch-key" aria-hidden="true" />
        </button>
        {plan.fronts.length > 0 && (
          <button type="button" className="cp-openall" onClick={() => setOpen(anyOpen ? new Set() : new Set(plan.fronts.map((f) => f.id)))}>{anyOpen ? t.none : t.all}</button>
        )}
      </div>
      <div className="cp-dock">
        <div className="cp-tabs" role="tablist" aria-label={t.choices}
          onKeyDown={(e) => {
            const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (d) { e.preventDefault(); go(tabs[(tabs.indexOf(tab) + d + tabs.length) % tabs.length], true); }
          }}>
          {tabs.map((k) => (
            <button key={k} type="button" role="tab" id={`cp-tab-${k}`} aria-selected={tab === k} aria-controls="cp-panel" tabIndex={tab === k ? 0 : -1} onClick={() => go(k)}>{t.tabs[k]}</button>
          ))}
        </div>
        <div className="cp-picks" role="tabpanel" id="cp-panel" aria-labelledby={`cp-tab-${tab}`}>
          {tab === "work" && <>{pick("work", offered("work", off), w.works)}{pick("room", WORKS[wall.work].rooms, w.rooms)}</>}
          {tab === "style" && pick("panel", offered("panel", off), w.panels)}
          {tab === "material" && (
            <>
              {pick("material", offered("material", off), w.materials)}
              <div className="cp-finishes">
                <p className="cp-legend">{t.wood}<b>{w.woods[wall.wood]}</b></p>
                {families.filter((f) => colours.some((id) => familyOf(id) === f)).map((f) => (
                  <div key={f} className="cp-family"><p>{w.families[f]}</p>{pick("wood", colours.filter((id) => familyOf(id) === f), w.woods, { look: "wood", legend: false })}</div>
                ))}
              </div>
              {wall.material !== "fabric" && wall.material !== "solid" && pick("core", offered("core", off), w.cores)}
            </>
          )}
          {tab === "storage" && (
            <>
              {w.unit[wall.work] && <label className="cp-check"><input type="checkbox" checked={wall.unit} onChange={(e) => set({ unit: e.target.checked, ...(e.target.checked ? { storage: WORKS[wall.work].start } : {}) })} /><span>{w.unit[wall.work]}</span></label>}
              {pick("storage", fittings(wall, off), w.storage, { many: true })}
              {opens(wall) && pick("opening", offered("opening", off), w.openings)}
            </>
          )}
          {tab === "size" && (
            <>
              {slider("width")}{slider("height")}
              {(wall.work === "entree" || wall.work === "vasque") && pick("mirror", mirrorShapes, w.mirrors, { look: "shape" })}
              <fieldset className="cp-group cp-group--light">
                <legend>{t.led}</legend>
                <div className="cp-row">
                  {lights.filter((l) => !why(wall, "light", l)).map((l) => (
                    <label key={l} className="cp-pick cp-pick--text"><input type="checkbox" name="cp-light" value={l} checked={wall.light.includes(l)} onChange={(e) => set({ light: e.target.checked ? [...wall.light, l] : wall.light.filter((x) => x !== l) })} /><span>{w.lights[l]}</span></label>
                  ))}
                </div>
              </fieldset>
            </>
          )}
        </div>
        <div className="cp-steps">
          <p className="cp-said" role="status">{said}</p>
          {studio && <Link className="link link--tap" href={studio} prefetch={false} onClick={() => track("wood_wall_3d", { panel: wall.panel })}>{t.studio}</Link>}
          {next && <button type="button" className="link link--tap cp-next" onClick={() => go(next)}>{t.next}{t.tabs[next].charAt(0).toLocaleLowerCase(lang) + t.tabs[next].slice(1)} →</button>}
        </div>
        {state === "ok" ? (
          <div className="cp-done" role="status"><p>{t.ok}</p><button type="button" className="link link--tap" onClick={() => setState("idle")}>{t.again}</button></div>
        ) : (
          <form className="cp-form" onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setState("busy");
            const r = await sendLead({ kind: "contact", name: f.get("name"), phone: f.get("phone"), message: text, website: f.get("website") || undefined }).catch(() => ({ ok: false as const, rate: undefined }));
            if (r.ok) track("wood_wall_request", { work: wall.work, panel: wall.panel, wood: wall.wood, material: wall.material });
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
