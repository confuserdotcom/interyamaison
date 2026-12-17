"use client";

import { useState } from "react";
import type { DesignItem } from "@/lib/design/document";
import { isRound } from "@/lib/mirror";
import { MAX_PIECES } from "@/lib/placement";
import { type Locale, dicts, shapeName } from "@/lib/site";
import { shopCopy } from "@/lib/shop/copy";
import { KINDS, type Kind, PL } from "./studioCopy";
import type { StudioState } from "./useStudioState";

/** a piece on the wall in a few words, the same in the list, the summary and the cart: "Néon « salam »", "Tableau 60 × 80 cm" */
export function itemName(item: DesignItem, lang: Locale): string {
  const p = item.piece;
  const type = shopCopy[lang].studio.types[p.kind];
  switch (p.kind) {
    case "mirror": {
      const shape = shapeName(dicts[lang], p.shape).toLowerCase();
      const size = isRound(p.shape) ? `Ø ${p.width} cm` : `${p.width} × ${p.height} cm`;
      return `${type} ${shape}, ${size}${p.qty > 1 ? ` (× ${p.qty})` : ""}`;
    }
    case "neon": return `${type} « ${p.image ? PL[lang].neon.drawing : p.text.replace(/\n/g, " / ")} »`;
    case "art": case "wood": return `${type} ${p.width} × ${p.height} cm`;
    case "wallpaper": return `${type}, ${PL[lang].paper.patterns[p.pattern].toLowerCase()}`;
  }
}

/**
 * Several pieces on one wall (CON-32): the list of what hangs on it, the piece in hand marked,
 * a button per piece to take it in hand, one to take it off, and a way to add another. Shown
 * under the type switch, so the type always speaks of the piece in hand.
 */
export function WallPieces({ lang, st }: { lang: Locale; st: StudioState }) {
  const c = PL[lang].many;
  const types = shopCopy[lang].studio.types;
  const { wallItems, activeAt, select, remove, add, canAdd } = st;
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const addable = KINDS.filter((k) => canAdd(k));
  const full = wallItems.length >= MAX_PIECES;
  const many = wallItems.length > 1;

  const addKind = (k: Kind) => {
    if (add(k)) { setAdding(false); setNote(null); }
    else setNote(c.noRoom);
  };

  return (
    <section className="onwall" aria-labelledby="onwall-h" data-wall-pieces={wallItems.length}>
      <p id="onwall-h" className="tag">{c.title}</p>
      {many && (
        <ol className="onwall-list">
          {wallItems.map((item, j) => {
            const name = itemName(item, lang);
            const on = j === activeAt;
            return (
              <li key={`${j}-${item.piece.kind}`} className={on ? "is-on" : undefined}>
                <button type="button" className="onwall-piece" aria-pressed={on} onClick={() => { select(j); setNote(null); }} data-piece={j}>
                  <span>{name}</span>
                  {on && <em>{c.inHand}</em>}
                </button>
                <button type="button" className="onwall-remove" aria-label={c.remove(name)} title={c.remove(name)} onClick={() => { remove(j); setNote(null); }} data-remove={j}>
                  <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.4" fill="none" /></svg>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {many && <p className="studio-note">{c.hint}</p>}
      {full ? <p className="studio-note">{c.full}</p> : adding ? (
        <fieldset className="onwall-add">
          <legend className="studio-note">{c.which}</legend>
          <div className="chips">
            {addable.map((k) => (
              <button key={k} type="button" className="chip" onClick={() => addKind(k)} data-add={k}><span>{types[k]}</span></button>
            ))}
            <button type="button" className="chip chip--quiet" onClick={() => { setAdding(false); setNote(null); }}><span>{c.cancel}</span></button>
          </div>
        </fieldset>
      ) : (
        <button type="button" className="btn btn--secondary onwall-open" onClick={() => setAdding(true)} data-add-open>
          <span aria-hidden="true">+</span> {c.add}
        </button>
      )}
      <p className="studio-note" role="status">{note}</p>
    </section>
  );
}
