import { type MirrorSpec, isRound, measure } from "@/lib/mirror";
import { type Pt, arch, blob, ellipse, rect, spline, sun } from "@/lib/sketch";
import { customPoints } from "@/lib/customOutline";
import { SITE_URL, dicts, shapeName } from "@/lib/site";

/** the design's lines, in the words the client saw in the configurator (French in the admin) */
export function designRows(spec: MirrorSpec, lang: "fr" | "en" = "fr"): [string, string][] {
  const t = dicts[lang], s = t.studio;
  const round = isRound(spec.shape);
  const nf = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const { glassArea, totalKg } = measure(spec);
  return [
    [t.config.shape, shapeName(t, spec.shape)],
    [s.dimensions, round ? s.diameter(spec.width) : s.size(spec.width, spec.height)],
    [t.config.frame, spec.frame === "none" ? s.noFrame : `${t.config.frames[spec.frame]}, ${s.thicknesses[spec.thickness].toLowerCase()}`],
    [t.config.glass, t.config.glasses[spec.glass] + (spec.bevel ? `, ${s.bevel.toLowerCase()}` : "") + (spec.antifog ? `, ${t.config.fog.toLowerCase()}` : "")],
    [t.config.led, spec.led === "none" ? s.leds.none : `${s.leds[spec.led]}, ${s.tones[spec.tone].toLowerCase()}`],
    [s.mount, spec.mount === "wall" ? `${s.mounts.wall}, ${s.fromFloor(spec.y)}` : s.mounts.floor],
    [s.qty, String(spec.qty)],
    [s.room, s.rooms[spec.room]],
    [s.area, `${nf.format(glassArea * spec.qty)} m²`],
    [s.weightAll, `≈ ${nf.format(totalKg)} kg`],
  ];
}

/** the public configurator, opened on exactly this design */
export const designLink = (query: string) => `${SITE_URL}/fr/configurateur?${query}`;

const FRAME: Record<string, string> = { brass: "#b08a4f", oak: "#C9A77C", walnut: "#7A5238", black: "#2b211c", none: "#cfc9c3" };
const GLASS: Record<string, string> = { clear: "#dde9ee", bronze: "#E6CBAA", smoked: "#BDB7B2" };
const LED: Record<string, string> = { warm: "#ffd49a", neutral: "#fff0dc", cool: "#dfeeff" };

/**
 * The mirror's outline at its real proportions, for a small static picture:
 * a path for the frame and one for the glass, plus the colours to fill them.
 */
export function designPicture(spec: MirrorSpec, box = { w: 220, h: 280 }) {
  const cx = box.w / 2, cy = box.h / 2;
  const k = Math.min((box.w - 40) / spec.width, (box.h - 40) / spec.height);
  const w = spec.width * k, h = (isRound(spec.shape) ? spec.width : spec.height) * k;
  const outline = (sx: number): Pt[] => {
    const W = w * sx, H = h * sx;
    switch (spec.shape) {
      case "arch": return arch(cx, cy, W, H);
      case "round": return ellipse(cx, cy, W / 2, W / 2);
      case "oval": return ellipse(cx, cy, W / 2, H / 2);
      case "organic": return blob(cx, cy, W / 2, H / 2);
      case "sun": return sun(cx, cy, Math.min(W, H) / 2);
      case "custom": return spec.custom ? customPoints(spec.custom, W, H, 96).map(([x, y]) => [cx + x, cy + y] as Pt) : rect(cx, cy, W, H, 10);
      default: return rect(cx, cy, W, H, 10);
    }
  };
  const framed = spec.frame !== "none";
  return {
    viewBox: `0 0 ${box.w} ${box.h}`,
    outer: spline(outline(1), true),
    glass: spline(outline(framed ? 0.9 : 1), true),
    frame: FRAME[spec.frame] ?? FRAME.none,
    fill: GLASS[spec.glass] ?? GLASS.clear,
    glow: spec.led === "none" ? null : LED[spec.tone] ?? LED.warm,
    framed,
  };
}
