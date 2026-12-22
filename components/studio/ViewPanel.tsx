"use client";

import { type Locale, dicts } from "@/lib/site";
import { type MomentId, MOMENTS, hourOf, momentOf } from "@/lib/daylight";
import { Toggle } from "./controls";
import { DimsIcon, LightIcon, PeopleIcon } from "./icons";
import { PL } from "./studioCopy";
import type { StudioState } from "./useStudioState";

/** what sits on the 3D view itself: the hint, the way back from the close-up, the quick toggles */
export function ViewPanel({ lang, st, moving, onDone }: { lang: Locale; st: StudioState; moving: boolean; onDone: () => void }) {
  const s = dicts[lang].studio;
  const p = PL[lang].pos;
  const q = PL[lang].quick;
  const h = PL[lang].hand;
  const { close, setClose, piece, view, show, people, wallItems, lookThrough, undo, redo, canUndo, canRedo, box, resetPlace, atHome } = st;
  // away from the room: the finish close-up, or someone's own eyes
  const away = close || people.eye;
  return (
    <>
      {away && !piece && (
        <button type="button" className="chip studio-back" onClick={() => { setClose(false); lookThrough(false); }}>
          <span>{s.backToRoom}</span>
        </button>
      )}
      <div className="studio-tools" role="toolbar" aria-label={`${p.undo}, ${p.redo}, ${p.reset}`}>
        <button type="button" className="tool" onClick={undo} disabled={!canUndo} aria-label={p.undo} title={`${p.undo} (Ctrl/⌘ Z)`}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7 4 12l5 5M4.5 12H15a5 5 0 0 1 0 10h-3" /></svg>
        </button>
        <button type="button" className="tool" onClick={redo} disabled={!canRedo} aria-label={p.redo} title={`${p.redo} (Ctrl/⌘ ⇧ Z)`}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 7 5 5-5 5M19.5 12H9a5 5 0 0 0 0 10h3" /></svg>
        </button>
        {box && (
          <button type="button" className="tool" data-tool="reset" onClick={resetPlace} disabled={atHome} aria-label={p.reset} title={p.reset}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /><circle cx="12" cy="12" r="5" /></svg>
          </button>
        )}
      </div>
      {/* the tip and the quick controls share the bottom row, so they never cover each other (CON-323) */}
      <div className="studio-foot">
        {moving ? (
          <div className="studio-moving">
            <p>{h.moving}</p>
            <button type="button" onClick={onDone} data-move-done>{h.done}</button>
          </div>
        ) : !away && (
          <p className="studio-hint" aria-hidden="true">
            {box || wallItems.length > 1 ? <><span className="t-mouse">{h.mouse}</span><span className="t-touch">{h.touch}</span></> : h.look}
          </p>
        )}
        <div className="studio-quick">
          {/* the time of day: the sun through the window, then the lamps and the LEDs */}
          <label className="chip chip-select">
            <span>
              <LightIcon /><i className="t-long">{s.light}</i>
              <select value={momentOf(view.hour)} onChange={(e) => show({ hour: hourOf(e.target.value as MomentId) })}>
                {MOMENTS.map((m) => <option key={m.id} value={m.id}>{s.moments[m.id]}</option>)}
              </select>
            </span>
          </label>
          {piece?.kind !== "wallpaper" && <Toggle on={view.dims} label={s.dims} short={q.dims} icon={<DimsIcon />} onChange={(dims) => show({ dims })} />}
          {!piece && <Toggle on={view.figure} label={s.people.show} short={q.people} icon={<PeopleIcon />} onChange={(figure) => { show({ figure }); if (!figure) lookThrough(false); }} />}
        </div>
      </div>
    </>
  );
}
