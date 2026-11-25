"use client";

import { heightRange, mountIds, slideRange } from "@/lib/mirror";
import { type Locale, dicts } from "@/lib/site";
import { Choice, Slider } from "./controls";
import type { StudioState } from "./useStudioState";

/** where the piece hangs on the wall (tab 2, "Position") */
export function PositionPanel({ lang, st }: { lang: Locale; st: StudioState }) {
  const s = dicts[lang].studio;
  const { spec, set, piece } = st;
  if (piece) return null;
  const wall = spec.mount === "wall";
  const [low, high] = heightRange(spec);
  const reach = slideRange(spec);
  return (
    <>
      <fieldset>
        <legend>{s.mount}</legend>
        <Choice name="mount" ids={mountIds} value={spec.mount} label={(id) => s.mounts[id]} onPick={(mount) => set({ mount })} />
      </fieldset>
      <fieldset>
        <legend>{s.where}</legend>
        <Slider label={s.posX} value={spec.x} min={-reach} max={reach} onChange={(x) => set({ x })} />
        {wall && <Slider label={s.posY} value={spec.y} min={low} max={high} onChange={(y) => set({ y })} />}
      </fieldset>
    </>
  );
}
