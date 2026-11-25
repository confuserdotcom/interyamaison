"use client";

import { type Locale, dicts } from "@/lib/site";
import { Toggle } from "./controls";
import type { StudioState } from "./useStudioState";

/** what sits on the 3D view itself: the hint, the way back from the close-up, the quick toggles */
export function ViewPanel({ lang, st }: { lang: Locale; st: StudioState }) {
  const s = dicts[lang].studio;
  const { close, setClose, piece, view, show, spec } = st;
  return (
    <>
      {!close && !piece && <p className="studio-hint" aria-hidden="true">{spec.mount === "wall" ? s.hintWall : s.hint}</p>}
      {close && !piece && (
        <button type="button" className="chip studio-back" onClick={() => setClose(false)}>
          <span>{s.backToRoom}</span>
        </button>
      )}
      <div className="studio-quick">
        <Toggle on={view.evening} label={s.evening} onChange={(evening) => show({ evening })} />
        {!piece && <Toggle on={view.dims} label={s.dims} onChange={(dims) => show({ dims })} />}
        <Toggle on={view.figure} label={s.figure} onChange={(figure) => show({ figure })} />
      </div>
    </>
  );
}
