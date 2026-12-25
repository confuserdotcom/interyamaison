// The non-mirror pieces the 3D studio can show: neon, framed art, wood walls
// and wallpaper. Like lib/mirror.ts, each travels in a link and is checked here.

import { type NeonFont, type NeonFx, neonFonts, neonFx } from "@/lib/neon/fonts";
export { type NeonFont, type NeonFx, neonFonts, neonFx };
import { type NeonColor, TUBES, TUBE_IDS, neonHex, parseNeonColor } from "@/lib/neon/spectrum";
import { toCurrentLink } from "@/lib/linkVersion";
import { LAYOUT, neonLines, wordsBox } from "@/lib/neon/size";
import { type NeonIcon, iconTube, neonIcons } from "@/lib/neon/icons";
// from their own files, not the whole of lib/boiserie: every shop page loads this one
import { madeCode, nearStyle, nearWood, readMade, withFinish } from "@/lib/boiserie/made";
import type { Wall } from "@/lib/boiserie/options";
import { photoRef } from "@/lib/uploads/photo";

export type { NeonColor };
/** every named colour (the tubes and the colour-changing one); any "#rrggbb" is allowed too */
export const neonColors = [...TUBE_IDS, "rgb"] as const;
export const neonBackings = ["clear", "black", "cut"] as const;
export type NeonBacking = (typeof neonBackings)[number];
export const artFrames = ["none", "black", "oak", "walnut", "brass", "white"] as const;
export type ArtFrame = (typeof artFrames)[number];
/** how the frame is built: a slim moulding, a wide one, or a box the canvas floats in */
export const artEdges = ["thin", "wide", "float"] as const;
export type ArtEdge = (typeof artEdges)[number];
export const woodStyles = ["slats", "screen", "panel"] as const;
export type WoodStyle = (typeof woodStyles)[number];
export const woods = ["oak", "walnut", "black", "white"] as const;
export type Wood = (typeof woods)[number];
export const patterns = ["arches", "zellige", "stripes", "palms", "plain", "custom"] as const;
export type Pattern = (typeof patterns)[number];
export const paperColors = ["terracotta", "sage", "sand", "green", "blue", "blush"] as const;
export type PaperColor = (typeof paperColors)[number];

/** the colour each named tube is drawn in, from the one list in lib/neon/spectrum */
export const NEON_HEX: Record<string, string> = { ...Object.fromEntries(TUBES.map((t) => [t.id, t.hex])), rgb: neonHex("rgb") };
export { neonHex };
export const WOOD_HEX: Record<Wood, string> = { oak: "#c49a6c", walnut: "#6e4a33", black: "#2a2522", white: "#efe9df" };
export const PAPER_HEX: Record<PaperColor, string> = {
  terracotta: "#c5734f", sage: "#9caf88", sand: "#dcc7a5", green: "#3f6b5a", blue: "#2f5d8a", blush: "#e8b4a8",
};
export const ART_FRAME_HEX: Record<ArtFrame, string> = { none: "transparent", black: "#2b2420", oak: "#c9a77c", walnut: "#6e4a33", brass: "#a8865a", white: "#f2eee6" };

/** the built-in paintings, by short name, for the art preview */
export const ARTWORKS: Record<string, string> = {
  peony: "/art/peony.webp", tree: "/art/tree.webp", medina: "/art/medina.webp",
  boat: "/art/boat.webp", blue: "/art/blue.webp", flowers: "/photos/tableau-fleurs-or.jpg",
};
/** the ones offered in the studio, straightened out of the atelier's own photos; "flowers" stays for old links, its photo shows it still wrapped */
export const artworks = ["peony", "tree", "medina", "boat", "blue"] as const;

/** the built-in paintings by the name the atelier uses: what a client and the admin read, never the key */
const ARTWORK_NAME: Record<"fr" | "en", Record<string, string>> = {
  fr: { peony: "Pivoine", tree: "Arbre", medina: "Médina", boat: "Voilier", blue: "Plume bleue", flowers: "Fleurs d’or" },
  en: { peony: "Peony", tree: "Tree", medina: "Medina", boat: "Sailboat", blue: "Blue feather", flowers: "Golden flowers" },
};
/** a painting's name in `lang`; an unknown key (an old link) is shown as it is rather than as nothing */
export const artworkName = (art: string, lang: "fr" | "en") => ARTWORK_NAME[lang][art] ?? art;

/** glow: how bright the sign is shown, 20-100 % (a dimmer comes with every sign) */
/** color2: the colour of the second line and the ones after it (CON-264); absent on a one-colour sign */
/** icon: a shape beside the words, after them unless iconAt is "start" (CON-266) */
export type NeonSpec = { kind: "neon"; text: string; font: NeonFont; color: NeonColor; color2?: NeonColor; icon?: NeonIcon; iconAt?: "start"; width: number; backing: NeonBacking; outdoor: boolean; glow: number; fx: NeonFx; image?: string };
/** edge, mat, zoom, cx and cy are absent at their plain value (slim frame, no mat, the picture whole and centred), so older links and prices read the same */
export type ArtSpec = { kind: "art"; art: string; image?: string; width: number; height: number; frame: ArtFrame; edge?: Exclude<ArtEdge, "thin">; mat?: true; zoom?: number; cx?: number; cy?: number };
/** made: a wall or a piece of furniture composed in wood (lib/boiserie/made.ts); style and wood are then the nearest plain ones */
export type WoodSpec = { kind: "wood"; style: WoodStyle; wood: Wood; width: number; height: number; led: boolean; made?: string };
export type PaperSpec = { kind: "wallpaper"; pattern: Pattern; color: PaperColor; area: number; hanging: boolean; image?: string };
export type PieceSpec = NeonSpec | ArtSpec | WoodSpec | PaperSpec;
export type PieceKind = PieceSpec["kind"];

export const PIECE_LIMITS = {
  neon: { width: [30, 200] as const, text: 24, glow: [20, 100] as const },
  art: { width: [30, 150] as const, height: [30, 200] as const, zoom: [100, 300] as const },
  wood: { width: [30, 400] as const, height: [60, 280] as const },
  wallpaper: { area: [2, 60] as const },
};

const clamp = (n: number, [a, b]: readonly [number, number]) => Math.min(b, Math.max(a, Math.round(n)));
const pick = <T extends string>(v: string | null, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d);
const num = (v: string | null, d: number) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
/** only our own uploads, site images, or the picture kept in this browser ("session") may be drawn on a wall */
/** a picture in the site's public storage (a client's upload): the only outside address a link may carry */
export const STORED_IMAGE_RE = /^https:\/\/[\w.-]+\.supabase\.co\/storage\/v1\/object\/public\//;
// a client photo's old public address is read as its site address: the bucket is private now (CON-209)
const safeImage = (v: string | null) => photoRef(v) ?? (v && (v === "session" || /^\/[\w\-/.]+$/.test(v) || STORED_IMAGE_RE.test(v)) ? v : undefined);

/** the frame's build, its mat and the part of the picture shown, from a link; only what differs from plain is kept */
function artExtras(q: URLSearchParams): Pick<ArtSpec, "edge" | "mat" | "zoom" | "cx" | "cy"> {
  const framed = q.get("frame") !== "none";
  const edge = pick(q.get("edge"), artEdges, "thin");
  const c = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(q.get("crop") ?? "");
  const zoom = c ? clamp(+c[1], PIECE_LIMITS.art.zoom) : 100, cx = c ? clamp(+c[2], [0, 100]) : 50, cy = c ? clamp(+c[3], [0, 100]) : 50;
  return { ...(framed && edge !== "thin" ? { edge } : {}), ...(framed && edge !== "float" && q.get("mat") === "1" ? { mat: true as const } : {}), ...(zoom !== 100 ? { zoom } : {}), ...(cx !== 50 ? { cx } : {}), ...(cy !== 50 ? { cy } : {}) };
}
/** whether the client chose which part of the picture shows */
export const cropped = (p: Pick<ArtSpec, "zoom" | "cx" | "cy">) => (p.zoom ?? 100) !== 100 || (p.cx ?? 50) !== 50 || (p.cy ?? 50) !== 50;
/** the white border inside the frame, in cm: it takes its room from the picture, the piece keeps its size */
export const matOf = (p: Pick<ArtSpec, "mat" | "width" | "height">) => (p.mat ? Math.round(Math.min(10, Math.max(4, Math.min(p.width, p.height) * 0.12))) : 0);
/** the part of a picture that fills a piece: its size and its top left corner, from 0 to 1 */
export function cropBox(picture: number, piece: number, { zoom = 100, cx = 50, cy = 50 }: Pick<ArtSpec, "zoom" | "cx" | "cy">) {
  const w = Math.min(1, piece / picture) / (zoom / 100), h = Math.min(1, picture / piece) / (zoom / 100);
  return { w, h, x: ((1 - w) * cx) / 100, y: ((1 - h) * cy) / 100 };
}

export function defaultPiece(kind: PieceKind): PieceSpec {
  switch (kind) {
    case "neon": return { kind, text: "salam", font: "script", color: "pink", width: 90, backing: "clear", outdoor: false, glow: 100, fx: "steady" };
    case "art": return { kind, art: "peony", width: 60, height: 80, frame: "brass" };
    case "wood": return { kind, style: "slats", wood: "oak", width: 120, height: 240, led: false };
    case "wallpaper": return { kind, pattern: "arches", color: "terracotta", area: 10, hanging: true };
  }
}

/** a composed wall as the studio's piece of wood */
export const woodOf = (w: Wall): WoodSpec => ({ kind: "wood", style: nearStyle(w.panel), wood: nearWood(w.wood), width: w.width, height: w.height, led: w.light.includes("top"), made: madeCode(w) });
/** what was composed, null for a plain wood wall */
export const madeOf = (p: WoodSpec): Wall | null => readMade(p.made, p.width, p.height);

export function pieceFromQuery(kind: PieceKind, link: URLSearchParams): PieceSpec {
  const q = toCurrentLink(link);
  const d = defaultPiece(kind);
  switch (d.kind) {
    case "neon": {
      // a line break stays: it is the second line of the sign
      const text = (q.get("text") ?? d.text).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f<>]/g, "").slice(0, PIECE_LIMITS.neon.text);
      const c2 = parseNeonColor(q.get("c2"));
      const icon = neonIcons.find((i) => i === q.get("icon"));
      return { kind: "neon", text: text || d.text, font: pick(q.get("font"), neonFonts, d.font), color: parseNeonColor(q.get("color")) ?? d.color,
        width: clamp(num(q.get("w"), d.width), PIECE_LIMITS.neon.width), backing: pick(q.get("backing"), neonBackings, d.backing), outdoor: q.get("out") === "1",
        glow: clamp(num(q.get("glow"), d.glow), PIECE_LIMITS.neon.glow), fx: pick(q.get("fx"), neonFx, d.fx), image: safeImage(q.get("img")),
        // only set when there is one: an old link reads exactly as before
        ...(c2 ? { color2: c2 } : {}), ...(icon ? { icon } : {}), ...(icon && q.get("ia") === "start" ? { iconAt: "start" as const } : {}) };
    }
    case "art":
      return { kind: "art", art: q.get("art") && ARTWORKS[q.get("art")!] ? q.get("art")! : d.art, image: safeImage(q.get("img")),
        width: clamp(num(q.get("w"), d.width), PIECE_LIMITS.art.width), height: clamp(num(q.get("h"), d.height), PIECE_LIMITS.art.height), frame: pick(q.get("frame"), artFrames, d.frame), ...artExtras(q) };
    case "wood": {
      // mw: the finish picked on a product's page, over the one it is drawn in
      const made = readMade(withFinish(q.get("made"), q.get("mw")), num(q.get("w"), d.width), num(q.get("h"), d.height));
      if (made) return woodOf(made);
      return { kind: "wood", style: pick(q.get("style"), woodStyles, d.style), wood: pick(q.get("wood"), woods, d.wood),
        width: clamp(num(q.get("w"), d.width), PIECE_LIMITS.wood.width), height: clamp(num(q.get("h"), d.height), PIECE_LIMITS.wood.height), led: q.get("led") === "1" };
    }
    case "wallpaper":
      return { kind: "wallpaper", pattern: pick(q.get("pattern"), patterns, d.pattern), color: pick(q.get("color"), paperColors, d.color),
        area: clamp(num(q.get("area"), d.area), PIECE_LIMITS.wallpaper.area), hanging: q.get("pose") !== "0", image: safeImage(q.get("img")) };
  }
}

export function pieceToQuery(p: PieceSpec): string {
  const q = new URLSearchParams({ type: p.kind });
  switch (p.kind) {
    case "neon": q.set("text", p.text); q.set("font", p.font); q.set("color", p.color.replace("#", "")); q.set("w", String(p.width)); q.set("backing", p.backing); if (p.outdoor) q.set("out", "1"); if (p.glow < 100) q.set("glow", String(p.glow)); if (p.fx !== "steady") q.set("fx", p.fx); if (neonSecondColor(p)) q.set("c2", neonSecondColor(p)!.replace("#", "")); if (neonIcon(p)) { q.set("icon", neonIcon(p)!); if (p.iconAt === "start") q.set("ia", "start"); } if (p.image) q.set("img", p.image); break;
    case "art": q.set("art", p.art); q.set("w", String(p.width)); q.set("h", String(p.height)); q.set("frame", p.frame);
      if (p.edge) q.set("edge", p.edge); if (p.mat) q.set("mat", "1"); if (cropped(p)) q.set("crop", [p.zoom ?? 100, p.cx ?? 50, p.cy ?? 50].join(".")); if (p.image) q.set("img", p.image); break;
    case "wood": q.set("style", p.style); q.set("wood", p.wood); q.set("w", String(p.width)); q.set("h", String(p.height)); if (p.led) q.set("led", "1"); if (p.made) q.set("made", p.made); break;
    case "wallpaper": q.set("pattern", p.pattern); q.set("color", p.color); q.set("area", String(p.area)); if (!p.hanging) q.set("pose", "0"); if (p.image) q.set("img", p.image); break;
  }
  return q.toString();
}

/** a sign with no words to count: a drawing, or an empty field. It is reckoned like the studio's first sign, "salam" */
const NO_WORDS = ["salam"];
/**
 * The lines that are really bent, for the size and the price: no blank line, no space at an end, one space
 * between words, an accented letter as one letter. What nobody sees on the sign must never move its price:
 * Enter after "Interya" took it from 1550 to 2600 DH (CON-277). A drawing's words are not drawn, so they do
 * not count either.
 */
export function bentLines(p: Pick<NeonSpec, "text" | "image">): string[] {
  const lines = p.image ? [] : neonLines(p.text.replace(/[\p{Cf}\uFE0F]/gu, ""));
  return lines.length ? lines : NO_WORDS;
}

/**
 * The second line's colour, when the sign really has two: two lines or more, a second colour that
 * differs from the first, letters (a drawing is one line) and not the colour-changing tube, which
 * already runs through every colour. Undefined otherwise: then the sign is one colour everywhere.
 */
export function neonSecondColor(p: NeonSpec): NeonColor | undefined {
  const c = p.color2;
  return c && c !== p.color && p.color !== "rgb" && c !== "rgb" && !p.image && bentLines(p).length > 1 ? c : undefined;
}

/** the shape beside the words, when there is one: a drawing has none (CON-266) */
export function neonIcon(p: NeonSpec): NeonIcon | undefined {
  return p.image ? undefined : p.icon;
}

/**
 * The height the tube, and so the price, is reckoned on: a rule of thumb, letters about 40 % as tall as
 * the sign is wide for a short word, plus 5 cm. Kept as it was: changing it changes prices.
 */
function heightFor(p: NeonSpec) {
  const bent = bentLines(p), lines = bent.length;
  const chars = Math.max(3, ...bent.map((l) => l.length));
  return Math.round(Math.min(p.width * 0.8, Math.max(18, (p.width / chars) * 1.6 * lines)) + 5);
}

/**
 * The sign's height in cm: as tall as its words are once they fill its width, in their own lettering
 * (CON-275). A drawing keeps the rule of thumb until its picture is known.
 */
export function neonHeight(p: NeonSpec) {
  const box = p.image ? null : wordsBox(p.font, bentLines(p).join("\n"), !!neonIcon(p));
  if (!box) return heightFor(p);
  const edge = 2 * LAYOUT.margin * p.width;
  const fit = Math.round(Math.min(p.width * 0.8 + 5, Math.max(18, (box.h * (p.width - edge)) / Math.max(1, box.w) + edge)));
  // one or two letters do not grow to the whole width: the sign would take more tube than its price covers
  return bentLines(p).join("").replace(/\s/g, "").length < 3 ? Math.min(fit, heightFor(p)) : fit;
}

/**
 * total length of tube, in metres: what a neon costs is mostly its tube. It is reckoned on the Latin
 * height for every lettering: a taller Arabic line has fewer, narrower letters in it, and keeping one
 * rule means a sign's estimate does not change with its lettering (CON-260).
 */
export function neonTubeM(p: NeonSpec) {
  const bent = bentLines(p);
  const letters = bent.join("").replace(/\s/g, "").length;
  // reckoned without the shape too: a shape always adds its own tube, it never makes a sign cheaper
  // by leaving the letters less room (CON-266)
  const h = heightFor(p) - 5;
  // a shape is about one line tall, and its outline is iconTube of its heights long
  const icon = neonIcon(p);
  const shape = icon ? iconTube(icon) * Math.min(h, (h / bent.length) * 1.2) : 0;
  return Math.max(1, (letters * h * 2.6 + shape) / 100);
}
