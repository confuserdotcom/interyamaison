"use client";

/**
 * What a photographer does after the shot, on screen: its own chunk (CON-355), fetched only on a
 * quality step that draws it (lib/quality.ts post), so the lowest step never downloads the effect
 * code. exportImage.ts builds the same chain for the download.
 */
import { Bloom, EffectComposer, LUT, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { LookupTexture, ToneMappingMode } from "postprocessing";
import { useEffect, useMemo } from "react";
import { gradeAt, lutData } from "@/lib/grade";
import type { MirrorSpec } from "@/lib/mirror";
import { POST } from "./postLook";

export type PostProps = { ao: "off" | "half" | "full"; msaa: boolean; room: MirrorSpec["room"]; evening: boolean };

/** The room's colour grade as a lookup table, rebuilt only when the room or the light changes. */
export function useGradeLut(room: MirrorSpec["room"], evening: boolean) {
  const lut = useMemo(() => {
    const t = new LookupTexture(lutData(gradeAt(room, evening)), 16);
    t.name = `${room}${evening ? "-evening" : ""}`;
    return t;
  }, [room, evening]);
  useEffect(() => () => lut.dispose(), [lut]);
  return lut;
}

/**
 * What a photographer does after the shot: shade where surfaces meet (N8AO, half size on
 * the middle step), the glow of lights brighter than white, the tone curve, the room's grade,
 * a soft vignette, and edge smoothing. exportImage.ts builds the same chain for the download.
 */
export function Post({ ao, msaa, room, evening }: PostProps) {
  const lut = useGradeLut(room, evening);
  return (
    <EffectComposer multisampling={msaa ? 4 : 0}>
      {ao !== "off" && <N8AO halfRes={ao === "half"} quality={ao === "half" ? "low" : "medium"} {...POST.ao} />}
      {/* only colours brighter than white glow: lamps and LEDs, never the walls */}
      <Bloom {...POST.bloom} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <LUT lut={lut} />
      <Vignette {...POST.vignette} />
      {!msaa && <SMAA />}
    </EffectComposer>
  );
}
