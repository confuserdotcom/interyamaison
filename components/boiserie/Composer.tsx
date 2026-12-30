"use client";
import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { track } from "@vercel/analytics";
import { sendLead } from "@/app/[lang]/leads";
import { useCart } from "@/components/shop/cart";
import { Pic } from "@/components/site/Pic";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import {
  DRESS_EVENT, type Item, STEP, TV_RANGE, TV_SIZES, WALL_EVENT, WOOD_EVENT, WORKS, type Family, type Key, type Panel, type Wall, type WallOff, type Work,
  choose, families, familyOf, finishPaint, finishes, fittings, isFree, itemsOf, lights, mirrorShapes, movedWords, offered, opens, readPick, readShape, readWood, startWall, tvBox, wallText, wallWords, why, whyWords,
} from "@/lib/boiserie";
import { layout } from "@/lib/boiserie/layout";
import { styleLook, workLook } from "@/lib/looks";
import { mad } from "@/lib/shop/money";
import type { Rates } from "@/lib/shop/rates";
import { wallPrice } from "@/lib/shop/wallPrice";
import type { Locale } from "@/lib/site";
import { Arrange, NicheTaps } from "./Arrange";
import { Pieces } from "./Pieces";
import { ShapeIcon, WallScene } from "./WallScene";

const tabs = ["work", "style", "material", "size", "storage", "light", "price"] as const;
type Tab = (typeof tabs)[number];

const T = {
  fr: {
    tabs: { work: "Ouvrage", style: "Style", material: "Matière", storage: "Rangements", size: "Mesures", light: "Lumière", price: "Mon prix" }, choices: "Votre projet en sept étapes", finishes: "Finitions", nothing: "Aucun", later: "Demander mon prix",
    work: "Ouvrage", room: "Pièce", panel: "Style", material: "Matière", wood: "Finition", core: "Cœur du panneau", storage: "Rangements", opening: "Ouverture", mirror: "Miroir", width: "Largeur", height: "Hauteur", led: "LED",
    light: "Lumière du mur", all: "Tout ouvrir", none: "Tout fermer", next: "Suivant : ",
    name: "Nom", phone: "Téléphone", send: "Recevoir mon prix", sending: "Envoi…", wa: "Ou sur WhatsApp",
    ok: "C’est reçu, avec votre projet tel que vous l’avez dessiné. L’atelier vous rappelle avec le prix.",
    bad: "Vérifiez votre nom et votre téléphone.", rate: "Trop de demandes d’un coup. Réessayez dans un moment, ou écrivez-nous sur WhatsApp.",
    note: "Sans engagement. L’atelier confirme la teinte, les mesures et le prix avant de commencer.", again: "Changer mon projet", picture: "Votre projet : ",
    tv: "Votre télé", inches: "pouces", other: "Autre taille", fit: (w: number, h: number, side: number) => `Écran de ${w} × ${h} cm : ${side} cm de bois de chaque côté.`,
    total: "Prix", from: "À partir de", quoted: "Sur devis", askAll: "L’atelier chiffre cet ouvrage et vous rappelle avec le prix.", askMore: (s: string) => `À chiffrer en plus : ${s}.`, extras: "Autres rangements",
    lines: { wall: "Bardage, pose comprise", light: "LED du mur", niche: "Niche", nicheLed: "LED de niche", glass: "Vitre", drawer: "Tiroir", mirror: "Miroir", set: "Remise sur l’ensemble" }, lightHow: "Les LED du mur sont à prix unique : allumez-en autant que vous voulez.",
  },
  en: {
    tabs: { work: "Piece", style: "Style", material: "Material", storage: "Storage", size: "Size", light: "Light", price: "My price" }, choices: "Your project in seven steps", finishes: "Finishes", nothing: "None", later: "Ask for my price",
    work: "Piece", room: "Room", panel: "Style", material: "Material", wood: "Finish", core: "Panel core", storage: "Storage", opening: "Opening", mirror: "Mirror", width: "Width", height: "Height", led: "LED",
    light: "Wall light", all: "Open everything", none: "Close everything", next: "Next: ",
    name: "Name", phone: "Phone", send: "Get my price", sending: "Sending…", wa: "Or on WhatsApp",
    ok: "We have it, with your project just as you designed it. The atelier will call you back with the price.",
    bad: "Please check your name and phone number.", rate: "Too many requests at once. Try again in a moment, or write to us on WhatsApp.",
    note: "No commitment. The atelier confirms the finish, the measurements and the price before starting.", again: "Change my project", picture: "Your project: ",
    tv: "Your TV", inches: "inches", other: "Other size", fit: (w: number, h: number, side: number) => `${w} × ${h} cm screen: ${side} cm of wood on each side.`,
    total: "Price", from: "From", quoted: "On quote", askAll: "The atelier works out this piece and calls you back with the price.", askMore: (s: string) => `To be quoted on top: ${s}.`, extras: "Other storage",
    lines: { wall: "Cladding, fitting included", light: "Wall LED", niche: "Niche", nicheLed: "Niche LED", glass: "Glass", drawer: "Drawer", mirror: "Mirror", set: "Set discount" }, lightHow: "Wall LEDs have one price: switch on as many as you like.",
  },
};

const calm = (): ScrollBehavior => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

/**
 * A wall or a piece of furniture in wood, composed on the page: tap, and the drawing changes; tap a door,
 * and it opens. Then a name and a phone number, no account, no other page. The request reaches the atelier
 * in words (lib/boiserie/text.ts). One question at a time: each step shows its main choice, the finer ones
 * wait in a line that says the current answer and opens on a tap; the name and the phone come last (CON-454). What cannot be made is greyed with its reason (lib/boiserie/rules.ts).
 */
export function Composer({ lang, whatsapp, off, rates }: { lang: Locale; whatsapp: string | null; off: WallOff; rates: Rates }) {
  const t = T[lang], w = wallWords(lang);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  useEarlyTaps(root);
  const [{ wall, moved }, setChosen] = useState<{ wall: Wall; moved: Key[] }>(() => ({ wall: startWall(off), moved: [] }));
  const [tab, setTab] = useState<Tab>("work");
  // the family of finishes on show; null: the one of the finish picked
  const [shownFamily, setShownFamily] = useState<Family | null>(null);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [lit, setLit] = useState(false);
  // the niche or drawer in hand, -1 for none
  const [picked, setPicked] = useState(-1);
  const [state, setState] = useState<"idle" | "busy" | "ok" | "bad" | "rate">("idle");
  const kept = useCart().filter((l) => l.slug?.startsWith("miroir")).map((l) => `${l.title} (${l.detail})`);
  const price = useMemo(() => wallPrice(wall, rates), [wall, rates]);
  const quoted = price.ask.includes("piece");
  const shownPrice = quoted ? t.quoted : `${price.ask.length ? `${t.from.toLocaleLowerCase(lang)} ` : ""}${mad(price.total, lang)}`;
  // the atelier reads the price the visitor saw
  const text = `${wallText(wall, lang, kept)}${quoted ? "" : ` ${lang === "fr" ? "Prix affiché :" : "Price shown:"} ${shownPrice}.`}`;
  const plan = useMemo(() => layout(wall), [wall]);
  const set = (part: Partial<Wall>) => {
    setChosen((x) => choose(x.wall, part, off));
    // other doors than before: they start closed
    if ("work" in part || "storage" in part || "unit" in part || "items" in part) setOpen(new Set());
    if ("work" in part || "storage" in part || "unit" in part) setPicked(-1);
    // a light just chosen is seen at once
    if ("light" in part) setLit(true);
    if ("material" in part) setShownFamily(null);
    if (state !== "busy") setState("idle");
  };

  // a mirror chosen in the shop arrives with its shape: from another page in the address, from this one as an event
  useEffect(() => {
    const take = (part: Partial<Wall>) => { setChosen((x) => ({ wall: choose(x.wall, part, off).wall, moved: [] })); setShownFamily(null); };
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
  const pick = <K extends Key>(key: K, list: readonly (Wall[K] extends readonly (infer V)[] ? V : Wall[K])[], names: Record<string, string>, { look = "text", many = false, legend = true }: { look?: "text" | "wood" | "shape" | "tile"; many?: boolean; legend?: boolean } = {}) => {
    const now = wall[key] as string | readonly string[];
    const has = (v: string) => (many ? now.includes(v) : now === v);
    const items = (list as readonly string[]).map((v) => ({ v, no: why(wall, key, v as never) }));
    const reasons = [...new Set(items.flatMap((x) => (x.no ? [whyWords(x.no, lang)] : [])))];
    return (
      <fieldset className={`cp-group cp-group--${key}`}>
        <legend className={legend ? undefined : "sr-only"}>{t[key as keyof typeof T.fr] as string}{look === "shape" && <b>{names[now as string]}</b>}</legend>
        <div className={look === "tile" ? "cp-row cp-row--tile" : "cp-row"}>
          {items.map(({ v, no }) => (
            <label key={v} className={`cp-pick cp-pick--${look}`} data-no={no ? "" : undefined} title={no ? whyWords(no, lang) : look === "text" || look === "tile" ? undefined : names[v]}>
              <input
                type={many ? "checkbox" : "radio"} name={`cp-${key}`} value={v} checked={has(v)} disabled={!!no && !has(v)} aria-label={names[v]}
                onChange={() => set({ [key]: many ? (has(v) ? (now as string[]).filter((x) => x !== v) : [...now, v]) : v } as Partial<Wall>)}
              />
              <span style={look === "wood" ? ({ background: finishPaint(v as Wall["wood"], true), backgroundSize: "cover" } as CSSProperties) : undefined}>
                {look === "shape" ? <ShapeIcon shape={v as Wall["mirror"]} /> : look === "tile" ? <><Pic src={key === "work" ? workLook(v as Work) : styleLook(v as Panel)} alt="" w={300} h={200} sizes="(min-width:700px) 180px, 124px" /><i>{names[v]}</i></> : look === "text" ? names[v] : null}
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

  /** a finer choice, folded in one line that says the answer */
  const fold = (key: string, name: string, value: string, body: ReactNode) => (
    <details key={`${tab}-${key}`} className="cp-fold" data-fold={key}><summary><span>{name}</span><b>{value}</b></summary>{body}</details>
  );

  const setItems = (items: Item[]) => { set({ items }); if (items.some((i, k) => i.led && !itemsOf(wall)[k]?.led)) setLit(true); };
  const placed = isFree(wall) ? itemsOf(wall) : [];
  const arranging = isFree(wall) && (tab === "storage" || (tab === "size" && placed.length > 0));
  const tvPick = () => {
    if (wall.work !== "tv") return null;
    const box = wall.tv ? tvBox(wall.tv) : null;
    return (
      <fieldset className="cp-group cp-tv">
        <legend>{t.tv}{wall.tv && <b>{wall.tv} {t.inches}</b>}</legend>
        <div className="cp-row">
          {TV_SIZES.map((v) => <label key={v} className="cp-pick cp-pick--text"><input type="radio" name="cp-tv" value={v} checked={wall.tv === v} aria-label={`${v} ${t.inches}`} onChange={() => set({ tv: v })} /><span>{v}″</span></label>)}
          {/* applied when it is left or on Enter: "5" on the way to "58" is not a television */}
          <label className="cp-tv-other"><span className="sr-only">{t.other}</span>
            <input key={wall.tv} inputMode="numeric" maxLength={3} placeholder={t.other} defaultValue={wall.tv && !(TV_SIZES as readonly number[]).includes(wall.tv) ? wall.tv : ""}
              onBlur={(e) => { const n = Number(e.target.value); if (e.target.value && n >= TV_RANGE[0] && n <= TV_RANGE[1]) set({ tv: n }); else e.target.value = ""; }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} />
          </label>
        </div>
        {box && <p className="cp-why" data-tv-fit="">{t.fit(Math.round(box.w), Math.round(box.h), Math.round((wall.width - box.w) / 2))}</p>}
      </fieldset>
    );
  };

  const colours = finishes(wall, off);
  const groups = families.filter((f) => colours.some((id) => familyOf(id) === f));
  const family = shownFamily && groups.includes(shownFamily) ? shownFamily : familyOf(wall.wood);
  const held = wall.storage.map((x) => w.storage[x]).join(", ");
  const unitName = wall.unit ? w.unit[wall.work] : undefined;
  const glow = wall.light.map((x) => w.lights[x]).join(", ") || t.nothing;
  const recap: [Tab, string][] = [
    ["work", w.rooms[wall.room].startsWith(w.works[wall.work]) ? w.rooms[wall.room] : `${w.works[wall.work]}, ${w.rooms[wall.room].toLocaleLowerCase(lang)}`], ["style", w.panels[wall.panel]], ["material", `${w.woods[wall.wood]}, ${w.materials[wall.material].toLocaleLowerCase(lang)}`],
    ["storage", [unitName, held].filter(Boolean).join(", ") || t.nothing], ["size", `${wall.tv ? `${lang === "fr" ? "Télé" : "TV"} ${wall.tv}″, ` : ""}${wall.width} × ${wall.height} cm`], ["light", glow],
  ];
  const next = tabs[tabs.indexOf(tab) + 1];
  const said = movedWords(wall, moved, lang);
  const anyOpen = open.size > 0;
  const go = (to: Tab, focus = false) => {
    setTab(to);
    if (to === "light") setLit(true);
    // a niche is in hand on arrival, so its size is there to change without having to find out how
    if ((to === "storage" || to === "size") && picked < 0) setPicked(placed.findIndex((i) => i.kind === "niche"));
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
  // a row of pictures that runs off a phone's screen opens on the one picked
  useEffect(() => {
    const row = root.current?.querySelector<HTMLElement>(".cp-row--tile"), on = row?.querySelector("input:checked")?.closest<HTMLElement>(".cp-pick");
    if (row && on) row.scrollLeft += on.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - on.offsetWidth) / 2;
  }, [tab, wall.work, wall.panel]);

  return (
    <div className="cp" ref={root} data-early="">
      <div className="cp-stage" ref={stage} data-lit={lit}>
        <div className="cp-picture" role="group" aria-label={t.picture + text.slice(text.indexOf(":") + 1).trim()}>
          <WallScene wall={wall} plan={plan} open={open} lang={lang} onToggle={(id) => setOpen((o) => { const n = new Set(o); if (!n.delete(id)) n.add(id); return n; })}>
            {arranging && <Arrange wall={wall} lang={lang} picked={picked} onPick={setPicked} onItems={setItems} />}
            {!arranging && <NicheTaps wall={{ ...wall, items: placed }} lang={lang} onPick={(i) => { go("storage"); setPicked(i); }} />}
          </WallScene>
        </div>
        {wall.light.length > 0 && <button type="button" title={t.light} className="wall-switch" role="switch" aria-checked={lit} aria-label={t.light} onClick={() => setLit((on) => !on)}>
          <span className="wall-switch-key" aria-hidden="true" />
        </button>}
        <p className="cp-price" aria-live="polite" data-total={quoted ? 0 : price.total}><span className="sr-only">{t.total} : </span>{shownPrice}</p>
        <div className="cp-acts">
          {plan.fronts.length > 0 && !arranging && <button type="button" className="cp-openall" onClick={() => setOpen(anyOpen ? new Set() : new Set(plan.fronts.map((f) => f.id)))}>{anyOpen ? t.none : t.all}</button>}
        </div>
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
          {tab === "work" && <>{pick("work", offered("work", off), w.works, { look: "tile", legend: false })}{fold("room", t.room, w.rooms[wall.room], pick("room", WORKS[wall.work].rooms, w.rooms, { legend: false }))}</>}
          {tab === "style" && pick("panel", offered("panel", off), w.panels, { look: "tile", legend: false })}
          {tab === "material" && (
            <>
              {pick("material", offered("material", off), w.materials, { legend: false })}
              <div className="cp-finishes">
                <p className="cp-legend">{t.wood}<b>{w.woods[wall.wood]}</b></p>
                {groups.length > 1 && (
                  <div className="cp-families" role="group" aria-label={t.finishes}>
                    {groups.map((f) => <button key={f} type="button" data-family={f} aria-pressed={f === family} onClick={() => setShownFamily(f)}>{w.families[f]}</button>)}
                  </div>
                )}
                {/* every family stays in the page, one on show */}
                {groups.map((f) => <div key={f} className="cp-family" hidden={f !== family}>{pick("wood", colours.filter((id) => familyOf(id) === f), w.woods, { look: "wood", legend: false })}</div>)}
              </div>
              {wall.material !== "fabric" && wall.material !== "solid" && fold("core", t.core, w.cores[wall.core], pick("core", offered("core", off), w.cores, { legend: false }))}
            </>
          )}
          {tab === "storage" && (
            <>
              {w.unit[wall.work] && <label className="cp-check"><input type="checkbox" checked={wall.unit} onChange={(e) => set({ unit: e.target.checked, ...(e.target.checked ? { storage: [...new Set([...wall.storage, ...WORKS[wall.work].start])] } : {}) })} /><span>{w.unit[wall.work]}</span></label>}
              {isFree(wall) && <Pieces wall={wall} lang={lang} picked={picked} onPick={setPicked} onItems={setItems} />}
              {isFree(wall)
                ? fold("storage", t.extras, wall.storage.filter((x) => x !== "niches" && x !== "drawers").map((x) => w.storage[x]).join(", ") || t.nothing, pick("storage", fittings(wall, off).filter((x) => x !== "niches" && x !== "drawers"), w.storage, { many: true, legend: false }))
                : pick("storage", fittings(wall, off), w.storage, { many: true, legend: false })}
              {opens(wall) && fold("opening", t.opening, w.openings[wall.opening], pick("opening", offered("opening", off), w.openings, { legend: false }))}
            </>
          )}
          {tab === "size" && (
            <>
              {tvPick()}
              <div className="cp-sizes">{slider("width")}{slider("height")}</div>
              {placed.length > 0 && <Pieces wall={wall} lang={lang} picked={picked} onPick={setPicked} onItems={setItems} />}
              {(wall.work === "entree" || wall.work === "vasque") && pick("mirror", mirrorShapes, w.mirrors, { look: "shape" })}
            </>
          )}
          {tab === "light" && (
            <fieldset className="cp-group cp-group--light">
              <legend className="sr-only">{t.led}</legend>
              <div className="cp-row cp-lights">
                {lights.filter((l) => !why(wall, "light", l)).map((l) => (
                  <label key={l} className="cp-pick cp-pick--text"><input type="checkbox" name="cp-light" value={l} checked={wall.light.includes(l)} onChange={(e) => set({ light: e.target.checked ? [...wall.light, l] : wall.light.filter((x) => x !== l) })} /><span>{w.lights[l]}</span></label>
                ))}
              </div>
              {!quoted && <p className="cp-why">{t.lightHow}</p>}
            </fieldset>
          )}
          {tab === "price" && !quoted && (
            <dl className="cp-bill">
              {price.lines.map((l) => <div key={l.id} data-line={l.id}><dt>{t.lines[l.id]}{l.qty > 1 && ` × ${l.qty}`}</dt><dd>{l.amount < 0 ? `− ${mad(-l.amount, lang)}` : mad(l.amount, lang)}</dd></div>)}
              <div className="cp-bill-total"><dt>{price.ask.length ? t.from : t.total}</dt><dd>{mad(price.total, lang)}</dd></div>
            </dl>
          )}
          {tab === "price" && price.ask.length > 0 && <p className="cp-why">{quoted ? t.askAll : t.askMore(price.ask.map((x) => w.storage[x as keyof typeof w.storage]).join(", ").toLocaleLowerCase(lang))}</p>}
          {tab === "price" && (
            <ul className="cp-recap">
              {recap.map(([k, v]) => <li key={k}><button type="button" onClick={() => go(k)}><span>{t.tabs[k]}</span><b>{v}</b></button></li>)}
            </ul>
          )}
        </div>
        {next && (
          <div className="cp-steps">
            <p className="cp-said" role="status">{said}</p>
            {next !== "price" && <button type="button" className="link link--tap cp-later" onClick={() => go("price")}>{t.later}</button>}
            <button type="button" className="btn btn--primary cp-next" onClick={() => go(next)}>{t.next}{t.tabs[next].charAt(0).toLocaleLowerCase(lang) + t.tabs[next].slice(1)}</button>
          </div>
        )}
        {/* the form stays in the page, so what was typed is kept when the visitor goes back to a choice */}
        <div className="cp-ask" hidden={tab !== "price"}>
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
    </div>
  );
}
