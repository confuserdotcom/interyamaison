"use client";

import { useState } from "react";
import { itemName } from "@/lib/design/words";
import type { Locale } from "@/lib/site";
import { studioWords } from "@/lib/shop/copy/studio";
import { OFFERED_KINDS, type Kind, PL } from "./studioCopy";
import type { StudioState } from "./useStudioState";

/**
 * Several pieces on one wall (CON-32): the list of what hangs on it, the piece in hand marked,
 * a button per piece to take it in hand, one to take it off, and a way to add another. Shown
 * under the type switch, so the type always speaks of the piece in hand.
 */
export function WallPieces({ lang, st }: { lang: Locale; st: StudioState }) {
  const c = PL[lang].many;
  const types = studioWords[lang].types;
  const { wallItems, activeAt, select, remove, add, canAdd } = st;
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const addable = OFFERED_KINDS.filter((k) => canAdd(k));
  const full = addable.length === 0;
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
            // the number the list shows: two mirrors of a set have the same name
            const off = c.remove(`${j + 1}, ${name}`);
            return (
              <li key={`${j}-${item.piece.kind}`} className={on ? "is-on" : undefined}>
                <button type="button" className="onwall-piece" aria-pressed={on} onClick={() => { select(j); setNote(null); }} data-piece={j}>
                  <span>{name}</span>
                  {on && <em>{c.inHand}</em>}
                </button>
                <button type="button" className="onwall-remove" aria-label={off} title={off} onClick={() => { remove(j); setNote(null); }} data-remove={j}>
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
