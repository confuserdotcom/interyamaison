import { DEFAULT_SPEC, normalize, toQuery, type ToneId } from "./mirror";
import { litShapes, lookFrames, lookShapes, lookTones, type LookShape } from "./looks";
import type { FrameId, Locale } from "./site";

const CM: Record<LookShape, [number, number]> = { round: [90, 90], arch: [80, 130], capsule: [60, 120], organic: [90, 110] };

/** as on the pictures: the arch and the organic mirror have no light of their own */
const lit = (s: LookShape) => (litShapes as readonly string[]).includes(s);

/** the studio link of every mirror on the ambiance pictures, by "shape-frame" and "shape-tone". Made on the server: the studio's rules stay out of the page's scripts. */
export function studioLooks(lang: Locale): Record<string, string> {
  const link = (shape: LookShape, frame: FrameId, tone: ToneId) => {
    const [width, height] = CM[shape];
    return `/${lang}/configurateur?${toQuery(normalize({ ...DEFAULT_SPEC, shape, width, height, frame, led: lit(shape) ? "back" : "none", tone }))}`;
  };
  return Object.fromEntries([
    ...lookShapes.flatMap((s) => lookFrames.map((f) => [`${s}-${f}`, link(s, f, "warm")])),
    ...litShapes.flatMap((s) => lookTones.map((t) => [`${s}-${t}`, link(s, "brass", t)])),
  ]);
}
