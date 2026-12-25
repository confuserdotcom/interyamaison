"use client";

import { enterRoom } from "@/lib/mirror";
import { pickableStyles } from "@/lib/roomSet";
import { type FloorId, WALLS, decorIds, WALL_LIMITS, type WallId, floorIds, parseWall, roomIds, wallHex, wallIds } from "@/lib/rooms";
import { type Locale, dicts } from "@/lib/site";
import { useState } from "react";
import { Choice, Fold, Section, Slider } from "./controls";
import { PL } from "./studioCopy";
import type { StudioState } from "./useStudioState";

/** a small picture of each floor for its chip; zellige is drawn in code, so it gets its glaze */
const floorSwatch = (id: FloorId) => (id === "zellige" ? "#ebe5da" : `url(/materials/floor-${id}-swatch.webp) center / cover`);

/** the room, the colour of its wall and its floor (tab 3, "Mur") */
export function WallPanel({ lang, st }: { lang: Locale; st: StudioState }) {
  const s = dicts[lang].studio;
  const { spec, set, setSpec } = st;
  const p = PL[lang].pos.paint;
  const custom = spec.wall.startsWith("#");
  const hex = wallHex(spec.wall);
  const z = PL[lang].pos.size;
  const f = PL[lang].pos.flooring;
  const dc = PL[lang].pos.decor;
  const sy = PL[lang].pos.style;
  const styles = pickableStyles();
  const g = PL[lang].groups;
  return (
    <>
      <Section title={g.place}>
        <Fold step="wall" id="room" title={s.room} value={s.rooms[spec.room]} open>
          <Choice name="room" ids={roomIds} value={spec.room} label={(id) => s.rooms[id]} onPick={(room) => setSpec((cur) => enterRoom(cur, room))} />
        </Fold>
        <Fold step="wall" id="wall-size" title={z.title} value={s.size(spec.ww, spec.wh)}>
          <Slider label={z.width} value={spec.ww} min={WALL_LIMITS.width[0]} max={WALL_LIMITS.width[1]} step={WALL_LIMITS.step} typed onChange={(ww) => set({ ww })} />
          <Slider label={z.height} value={spec.wh} min={WALL_LIMITS.height[0]} max={WALL_LIMITS.height[1]} step={WALL_LIMITS.step} typed onChange={(wh) => set({ wh })} />
          <p className="studio-note">{z.note}</p>
        </Fold>
        <Fold step="wall" id="decor" title={dc.title} value={dc.levels[spec.decor]}>
          <Choice name="decor" ids={decorIds} value={spec.decor} label={(id) => dc.levels[id]} onPick={(decor) => set({ decor })} />
        </Fold>
        {/* only once a second style is built somewhere: no choice that changes nothing */}
        {styles.length > 1 && (
          <Fold step="wall" id="style" title={sy.title} value={sy.styles[spec.style]}>
            <Choice name="style" ids={styles} value={spec.style} label={(id) => sy.styles[id]} onPick={(style) => set({ style })} />
          </Fold>
        )}
      </Section>
      <Section title={g.colours}>
        <Fold step="wall" id="wall" title={s.wall} value={custom ? hex : s.walls[spec.wall as WallId]} swatch={hex}>
          <Choice tiles name="wall" ids={wallIds} value={spec.wall as WallId} label={(id) => s.walls[id]} swatch={(id) => WALLS[id]} onPick={(c) => set({ wall: c })} />
          <div className={`wall-custom${custom ? " is-on" : ""}`}>
            <label className="chip">
              <input type="color" value={hex} aria-label={p.custom} onChange={(e) => set({ wall: parseWall(e.target.value) ?? spec.wall })} />
              <span><b style={{ background: hex }} />{p.custom}</span>
            </label>
            <HexInput key={hex} value={hex} label={p.hex} onPick={(c) => set({ wall: c })} />
          </div>
        </Fold>
        <Fold step="wall" id="floor" title={f.title} value={f.floors[spec.floor]} swatch={floorSwatch(spec.floor)}>
          <Choice tiles name="floor" ids={floorIds} value={spec.floor} label={(id) => f.floors[id]} swatch={floorSwatch} onPick={(floor) => set({ floor })} />
        </Fold>
      </Section>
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
