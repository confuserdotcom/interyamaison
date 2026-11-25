"use client";

import { enterRoom } from "@/lib/mirror";
import { WALLS, roomIds, wallIds } from "@/lib/rooms";
import { type Locale, dicts } from "@/lib/site";
import { Choice } from "./controls";
import type { StudioState } from "./useStudioState";

/** the room and the colour of its wall (tab 3, "Mur") */
export function WallPanel({ lang, st }: { lang: Locale; st: StudioState }) {
  const s = dicts[lang].studio;
  const { spec, set, setSpec } = st;
  return (
    <>
      <fieldset>
        <legend>{s.room}</legend>
        <Choice name="room" ids={roomIds} value={spec.room} label={(id) => s.rooms[id]} onPick={(room) => setSpec((cur) => enterRoom(cur, room))} />
      </fieldset>
      <fieldset>
        <legend>{s.wall}</legend>
        <Choice name="wall" ids={wallIds} value={spec.wall} label={(id) => s.walls[id]} swatch={(id) => WALLS[id]} onPick={(c) => set({ wall: c })} />
      </fieldset>
    </>
  );
}
