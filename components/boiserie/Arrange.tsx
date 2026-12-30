"use client";
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import { STEP, type Item, type Wall, itemsOf, place, settle } from "@/lib/boiserie";
import type { Locale } from "@/lib/site";

const T = {
  fr: { group: "Placer les niches et les tiroirs", resize: "Changer la taille de la niche", niche: "Niche", drawer: "Tiroir", at: (x: number, y: number) => `à ${x} cm du bord, ${y} cm du sol`,
    how: "Flèches : déplacer. Majuscule et flèches : changer la taille. Suppr : retirer.", stretch: "Agrandir ou réduire", blocked: "La place est prise." },
  en: { group: "Place the niches and drawers", resize: "Resize the niche", niche: "Niche", drawer: "Drawer", at: (x: number, y: number) => `${x} cm from the edge, ${y} cm from the floor`,
    how: "Arrows: move. Shift and arrows: resize. Delete: remove.", stretch: "Make it bigger or smaller", blocked: "Something is already there." },
};
/** the sides a corner pulls: 1 the right or the top, -1 the left or the bottom */
const CORNERS = [["ne", 1, 1], ["nw", -1, 1], ["se", 1, -1], ["sw", -1, -1]] as const;
type Hold = { i: number; dx: -1 | 0 | 1; dy: -1 | 0 | 1; px: number; py: number; from: Item; cm: number };

/** on the other steps the wall shows no grid, but a tap on a niche still picks it up: that is where a visitor looks for its size */
export function NicheTaps({ wall, lang, onPick }: { wall: Wall; lang: Locale; onPick: (i: number) => void }) {
  const t = T[lang];
  return itemsOf(wall).map((it, i) => it.kind === "niche" && (
    <div key={i} className="ws-at ws-tapper" style={{ "--x": it.x, "--y": it.y, "--rw": it.w, "--rh": it.h } as CSSProperties}>
      <button type="button" className="ws-niche-tap" aria-label={`${t.resize} ${it.w} × ${it.h} cm`} onClick={() => onPick(i)} />
    </div>
  ));
}

/**
 * The grid laid over the wall while its niches and drawers are being placed (CON-167): drag one to move it,
 * pull a corner to resize it, or use the arrow keys. A square is 10 cm and a piece snaps every 5. What is
 * allowed is decided by lib/boiserie/items.ts; here a move that is refused leaves the piece where it was.
 */
export function Arrange({ wall, lang, picked, onPick, onItems }: { wall: Wall; lang: Locale; picked: number; onPick: (i: number) => void; onItems: (items: Item[]) => void }) {
  const t = T[lang];
  const items = itemsOf(wall);
  const grid = useRef<HTMLDivElement>(null);
  const hold = useRef<Hold | null>(null);
  const [blocked, setBlocked] = useState(false);

  /** one side of a box pulled by a corner: the opposite side stays where it is */
  const pull = (it: Item, dx: number, dy: number, byX: number, byY: number): Partial<Item> => {
    // never past the edge of the wood on the side that is pulled, or the far side would move instead
    const w = Math.min(it.w + dx * byX, dx < 0 ? it.x + it.w : wall.width - it.x), h = Math.min(it.h + dy * byY, dy < 0 ? it.y + it.h : wall.height - it.y);
    const to = settle(wall, { ...it, x: 0, y: 0, w, h });
    return { w: to.w, h: to.h, x: dx < 0 ? it.x + it.w - to.w : it.x, y: dy < 0 ? it.y + it.h - to.h : it.y };
  };
  const attempt = (i: number, part: Partial<Item>) => {
    const next = place(wall, items, i, part);
    setBlocked(!next);
    if (next && JSON.stringify(next[i]) !== JSON.stringify(items[i])) onItems(next);
  };
  const down = (i: number, dx: Hold["dx"], dy: Hold["dy"]) => (e: PointerEvent<HTMLElement>) => {
    if (e.button) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    hold.current = { i, dx, dy, px: e.clientX, py: e.clientY, from: items[i], cm: wall.width / grid.current!.getBoundingClientRect().width };
    onPick(i);
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const h = hold.current;
    if (!h) return;
    e.stopPropagation();
    const x = (e.clientX - h.px) * h.cm, y = -(e.clientY - h.py) * h.cm;
    attempt(h.i, h.dx || h.dy ? pull(h.from, h.dx, h.dy, x, y) : { x: h.from.x + x, y: h.from.y + y });
  };
  const up = () => { hold.current = null; setBlocked(false); };
  const keys = (i: number) => (e: KeyboardEvent) => {
    const by = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, STEP], ArrowDown: [0, -STEP] }[e.key];
    if (by) {
      e.preventDefault();
      attempt(i, e.shiftKey ? { w: items[i].w + by[0], h: items[i].h + by[1] } : { x: items[i].x + by[0], y: items[i].y + by[1] });
    } else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); onItems(items.filter((_, k) => k !== i)); onPick(-1); }
  };

  return (
    <div ref={grid} className="ws-at ws-grid" role="group" aria-label={t.group} aria-describedby="ws-grid-how" style={{ "--x": 0, "--y": 0, "--rw": wall.width, "--rh": wall.height } as CSSProperties}>
      <p id="ws-grid-how" className="sr-only">{t.how}</p>
      <p className="sr-only" role="status">{blocked ? t.blocked : ""}</p>
      {items.map((it, i) => (
        <div key={i} className="ws-at ws-item" data-kind={it.kind} data-on={i === picked} data-blocked={i === picked && blocked} style={{ "--x": it.x, "--y": it.y, "--rw": it.w, "--rh": it.h } as CSSProperties}>
          <button type="button" className="ws-item-move" aria-pressed={i === picked} aria-label={`${t[it.kind]} ${it.w} × ${it.h} cm, ${t.at(it.x, it.y)}`}
            onPointerDown={down(i, 0, 0)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onFocus={() => onPick(i)} onKeyDown={keys(i)} />
          {i === picked && <span className="ws-item-size" data-below={it.y + it.h > wall.height - 30} aria-hidden="true">{it.w} × {it.h}</span>}
          {/* the corners are for a pointer: the keyboard has Shift and arrows, and the boxes under the wall */}
          {i === picked && CORNERS.filter(([, , dy]) => it.kind === "niche" || dy > 0).map(([id, dx, dy]) => (
            <span key={id} className="ws-corner" data-corner={id} title={t.stretch} onPointerDown={down(i, dx, it.kind === "niche" ? dy : 0)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
          ))}
        </div>
      ))}
    </div>
  );
}
