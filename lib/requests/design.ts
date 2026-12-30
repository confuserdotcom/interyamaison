import { type MirrorSpec, glassSize, hasPanel, insetOutline, isOpen, isRound, measure, outline as studioOutline, outerOutline, shapeOutline, spacerCount } from "@/lib/mirror";
import { type Pt, arch, blob, capsule, ellipse, rect, spline, sun } from "@/lib/sketch";
import { customPoints } from "@/lib/customOutline";
import { mountKey } from "@/lib/rooms";
import { SITE_URL, dicts, shapeName } from "@/lib/site";

/**
 * The size and frame lines of a mirror, shared by the studio's summary and the admin. With a
 * frame of its own outline (CON-71) the size is the whole panel's, and the glass gets a line.
 */
export function sizeRows(spec: MirrorSpec, lang: "fr" | "en" = "fr"): [string, string][] {
  const t = dicts[lang], s = t.studio;
  const frame: [string, string] = [t.config.frame, spec.frame === "none" ? s.noFrame : // the strip has one width now (CON-167): only an older design with another one says it
    t.config.frames[spec.frame] + (spec.thickness === "thin" ? "" : `, ${s.thicknesses[spec.thickness].toLowerCase()}`) + (spec.double ? `, ${s.double.toLowerCase()}` : "")];
  if (!hasPanel(spec)) return [[s.dimensions, isRound(spec.shape) ? s.diameter(spec.width) : s.size(spec.width, spec.height)], frame];
  const g = glassSize(spec), gw = Math.round(g.w), gh = Math.round(g.h);
  const roundPanel = spec.fo === "round" || spec.fo === "sun";
  return [
    [s.dimensions, roundPanel ? s.diameter(spec.width) : s.size(spec.width, spec.height)],
    frame,
    [s.outline, `${s.outlines[spec.fo]}, ${isOpen(spec) ? s.openOf(spec.pm, spacerCount(spec)) : s.panelOf(spec.pm)}`],
    [s.glassSize, `${shapeName(t, spec.shape)}, ${isRound(spec.shape) ? s.diameter(gw) : s.size(gw, gh)}` + (spec.raised ? `, ${s.raised.toLowerCase()}` : "")],
  ];
}

/** the design's lines, in the words the client saw in the configurator (French in the admin) */
export function designRows(spec: MirrorSpec, lang: "fr" | "en" = "fr"): [string, string][] {
  const t = dicts[lang], s = t.studio;
  const nf = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const { glassArea, totalKg } = measure(spec);
  return [
    [t.config.shape, shapeName(t, spec.shape)],
    ...sizeRows(spec, lang),
    [t.config.glass, t.config.glasses[spec.glass] + (spec.bevel ? `, ${s.bevel.toLowerCase()}` : "") + (spec.antifog ? `, ${t.config.fog.toLowerCase()}` : "")],
    [t.config.led, spec.led === "none" ? s.leds.none : `${(hasPanel(spec) ? s.ledsPanel : s.leds)[spec.led]}, ${s.tones[spec.tone].toLowerCase()}`],
    [s.mount, spec.mount === "wall" ? `${s.mounts.wall}, ${s.fromFloor(spec.y)}` : s.mounts[mountKey("floor", spec.room)]],
    [s.qty, String(spec.qty)],
    [s.room, s.rooms[spec.room]],
    [s.area, `${nf.format(glassArea * spec.qty)} m²`],
    [s.weightAll, `≈ ${nf.format(totalKg)} kg`],
  ];
}

/** the public configurator, opened on exactly this design */
export const designLink = (query: string) => `${SITE_URL}/fr/configurateur?${query}`;

const FRAME: Record<string, string> = { brass: "#b08a4f", silver: "#c3c7cb", oak: "#C9A77C", walnut: "#7A5238", black: "#2b211c", none: "#cfc9c3" };
const GLASS: Record<string, string> = { clear: "#dde9ee", bronze: "#E6CBAA", smoked: "#BDB7B2" };
const LED: Record<string, string> = { warm: "#ffd49a", neutral: "#fff0dc", cool: "#dfeeff" };

/**
 * The mirror's outline at its real proportions, for a small static picture:
 * a path for the frame and one for the glass, plus the colours to fill them.
 */
export function designPicture(spec: MirrorSpec, box = { w: 220, h: 280 }) {
  if (hasPanel(spec)) return panelPicture(spec, box);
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
      case "capsule": return capsule(cx, cy, W, H);
      // the studio's own outline, in metres, scaled: its waves are sized for real centimetres
      case "wavy": return studioOutline("wavy", spec.width * sx, spec.height * sx, 96).map(([x, y]) => [cx + x * 100 * k, cy - y * 100 * k] as Pt);
      case "halfmoon": case "drop": case "cloud": return studioOutline(spec.shape, spec.width * sx, spec.height * sx, 96).map(([x, y]) => [cx + x * 100 * k, cy - y * 100 * k] as Pt);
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

/** a mirror set in a frame panel (CON-71): the panel's outline and the glass inside it, from the same maths as the studio */
function panelPicture(spec: MirrorSpec, box: { w: number; h: number }) {
  const cx = box.w / 2, cy = box.h / 2;
  const k = Math.min((box.w - 40) / spec.width, (box.h - 40) / spec.height) * 100;
  // the outlines are in metres, y up: scale to the box, y down
  const toBox = (pts: Pt[]) => pts.map(([x, y]) => [cx + x * k, cy - y * k] as Pt);
  return {
    viewBox: `0 0 ${box.w} ${box.h}`,
    // an open frame (CON-84) is drawn as a ring: its inside, turned the other way, cuts a hole
    outer: spline(toBox(outerOutline(spec, 96)), true) + (isOpen(spec) ? " " + spline(toBox(insetOutline(outerOutline(spec, 96), 0.04)).reverse(), true) : ""),
    glass: spline(toBox(shapeOutline(spec, 96)), true),
    frame: FRAME[spec.frame] ?? FRAME.none,
    fill: GLASS[spec.glass] ?? GLASS.clear,
    glow: spec.led === "none" ? null : LED[spec.tone] ?? LED.warm,
    framed: true,
  };
}
