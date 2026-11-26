"use client";

import { enterRoom } from "@/lib/mirror";
import { WALLS, type WallId, parseWall, roomIds, wallHex, wallIds } from "@/lib/rooms";
import { type Locale, dicts } from "@/lib/site";
import { useState } from "react";
import { Choice } from "./controls";
import { PL } from "./studioCopy";
import type { StudioState } from "./useStudioState";

/** the room and the colour of its wall (tab 3, "Mur") */
export function WallPanel({ lang, st }: { lang: Locale; st: StudioState }) {
  const s = dicts[lang].studio;
  const { spec, set, setSpec } = st;
  const p = PL[lang].pos.paint;
  const custom = spec.wall.startsWith("#");
  const hex = wallHex(spec.wall);
  return (
    <>
      <fieldset>
        <legend>{s.room}</legend>
        <Choice name="room" ids={roomIds} value={spec.room} label={(id) => s.rooms[id]} onPick={(room) => setSpec((cur) => enterRoom(cur, room))} />
      </fieldset>
      <fieldset>
        <legend>{s.wall}</legend>
        <Choice name="wall" ids={wallIds} value={spec.wall as WallId} label={(id) => s.walls[id]} swatch={(id) => WALLS[id]} onPick={(c) => set({ wall: c })} />
        <div className={`wall-custom${custom ? " is-on" : ""}`}>
          <label className="chip">
            <input type="color" value={hex} aria-label={p.custom} onChange={(e) => set({ wall: parseWall(e.target.value) ?? spec.wall })} />
            <span><b style={{ background: hex }} />{p.custom}</span>
          </label>
          <HexInput key={hex} value={hex} label={p.hex} onPick={(c) => set({ wall: c })} />
        </div>
      </fieldset>
    </>
  );
}

/** six hex digits, applied on Enter or when the field loses focus; anything else is put back */
function HexInput({ value, label, onPick }: { value: string; label: string; onPick: (c: `#${string}`) => void }) {
  const [text, setText] = useState(value.slice(1));
  const apply = () => {
    const c = parseWall(text);
    if (c && c.startsWith("#")) onPick(c as `#${string}`);
    else setText(value.slice(1));
  };
  return (
    <label className="hex-input">
      <span aria-hidden="true">#</span>
      <input
        type="text" inputMode="text" maxLength={7} spellCheck={false} autoComplete="off" aria-label={label} value={text}
        onChange={(e) => setText(e.target.value.replace(/^#/, ""))}
        onBlur={apply}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } if (e.key === "Escape") setText(value.slice(1)); }}
      />
    </label>
  );
}
