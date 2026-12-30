"use client";
import { useState } from "react";
import { ITEMS_MAX, ITEM_CM, STEP, type Item, type Wall, addItem, hasUnitFronts, itemsOf, place, WORKS } from "@/lib/boiserie";
import type { Locale } from "@/lib/site";

const T = {
  fr: { how: "Touchez une pièce sur le mur pour changer sa taille ou sa place.", free: "Tirez ses coins sur le mur, ou réglez-la ici au centimètre.", less: "moins", more: "plus", add: { niche: "Ajouter une niche", drawer: "Ajouter un tiroir" }, name: { niche: "Niche", drawer: "Tiroir" },
    w: "Largeur", h: "Hauteur", x: "Du bord gauche", y: "Du sol", led: "LED", glass: "Vitre", remove: "Retirer", full: "Plus de place sur ce mur. Élargissez-le ou retirez une pièce.", taken: "Cette place est prise.", list: "Pièces posées sur le mur", deep: "30 cm de profondeur" },
  en: { how: "Tap a piece on the wall to change its size or its place.", free: "Pull its corners on the wall, or set it here to the centimetre.", less: "less", more: "more", add: { niche: "Add a niche", drawer: "Add a drawer" }, name: { niche: "Niche", drawer: "Drawer" },
    w: "Width", h: "Height", x: "From the left", y: "From the floor", led: "LED", glass: "Glass", remove: "Remove", full: "No room left on this wall. Make it wider or remove a piece.", taken: "Something is already there.", list: "Pieces on the wall", deep: "30 cm deep" },
};

/** a size typed in cm: applied when the field is left or on Enter, so "120" is not read as "1" on the way */
function Cm({ label, value, onSet, range: [min, max], t }: { label: string; value: number; onSet: (n: number) => void; range: readonly [number, number]; t: (typeof T)["fr"] }) {
  const [typed, setTyped] = useState<string | null>(null);
  const apply = () => { if (typed !== null && typed !== "") onSet(Number(typed)); setTyped(null); };
  const step = (by: number, word: string, off: boolean) => <button type="button" className="cp-step" aria-label={`${label} : ${word}`} disabled={off} onClick={() => onSet(value + by)}>{by < 0 ? "−" : "+"}</button>;
  return (
    <div className="cp-cm"><span aria-hidden="true">{label}</span>
      <span className="cp-cm-in">{step(-STEP, t.less, value <= min)}<input aria-label={`${label} (cm)`} inputMode="numeric" maxLength={3} value={typed ?? value} onFocus={(e) => e.target.select()} onChange={(e) => setTyped(e.target.value.replace(/\D/g, ""))} onBlur={apply} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } }} />{step(STEP, t.more, value >= max)}<span aria-hidden="true">cm</span></span>
    </div>
  );
}

/** The niches and drawers of the wall, under the drawing: add one, pick one, and give its exact size and place. Dragging does the same on the wall (Arrange.tsx). */
export function Pieces({ wall, lang, picked, onPick, onItems }: { wall: Wall; lang: Locale; picked: number; onPick: (i: number) => void; onItems: (items: Item[]) => void }) {
  const t = T[lang];
  const items = itemsOf(wall), on = items[picked];
  const [said, setSaid] = useState("");
  const kinds = (["niche", "drawer"] as const).filter((k) => k === "niche" || (WORKS[wall.work].unit && !hasUnitFronts(wall)));
  const change = (part: Partial<Item>) => { const next = place(wall, items, picked, part); setSaid(next ? "" : t.taken); if (next) onItems(next); };
  return (
    <div className="cp-pieces">
      <div className="cp-row">
        {kinds.map((k) => (
          <button key={k} type="button" className="cp-add" data-add={k} disabled={items.length >= ITEMS_MAX} onClick={() => {
            const next = addItem(wall, items, k);
            setSaid(next ? "" : t.full);
            if (next) { onItems(next); onPick(next.length - 1); }
          }}><span aria-hidden="true">+</span> {t.add[k]}</button>
        ))}
      </div>
      {items.length > 0 && (
        <div className="cp-row" role="group" aria-label={t.list}>
          {items.map((it, i) => <button key={i} type="button" className="cp-piece" aria-pressed={i === picked} onClick={() => { onPick(i); setSaid(""); }}>{t.name[it.kind]} {it.w} × {it.h}</button>)}
        </div>
      )}
      {on ? (
        <div className="cp-piece-set" data-piece={on.kind}>
          <Cm t={t} range={[ITEM_CM[on.kind].w[0], Math.min(ITEM_CM[on.kind].w[1], wall.width)]} label={t.w} value={on.w} onSet={(w) => change({ w })} />
          {ITEM_CM[on.kind].h[0] !== ITEM_CM[on.kind].h[1] && <Cm t={t} range={[ITEM_CM[on.kind].h[0], Math.min(ITEM_CM[on.kind].h[1], wall.height)]} label={t.h} value={on.h} onSet={(h) => change({ h })} />}
          <Cm t={t} range={[0, wall.width - on.w]} label={t.x} value={on.x} onSet={(x) => change({ x })} />
          <Cm t={t} range={[0, wall.height - on.h]} label={t.y} value={on.y} onSet={(y) => change({ y })} />
          {on.kind === "niche" && (["led", "glass"] as const).map((k) => (
            <label key={k} className="cp-check"><input type="checkbox" name={`piece-${k}`} checked={on[k]} onChange={(e) => change({ [k]: e.target.checked })} /><span>{t[k]}</span></label>
          ))}
          <button type="button" className="link link--tap cp-remove" onClick={() => { onItems(items.filter((_, k) => k !== picked)); onPick(-1); }}>{t.remove}</button>
        </div>
      ) : null}
      {items.length > 0 && <p className="cp-why">{on ? t.free : t.how}</p>}
      <p className="cp-why" role="status">{said}</p>
    </div>
  );
}
