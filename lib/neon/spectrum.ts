// The colours a neon sign can be. The atelier bends LED tubes, and those come in
// a fixed set of colours; a buyer may still pick any colour on the wheel, and is
// then shown the real tube closest to it. This is the one list: the studio, the
// product pages, the catalogue finishes and the price all read it.

export type Tube = {
  id: string;
  hex: string;
  /** colour temperature, for the whites */
  kelvin?: number;
  label: { fr: string; en: string };
};

export const TUBES = [
  { id: "candle", hex: "#ff9b45", kelvin: 2200, label: { fr: "Bougie", en: "Candlelight" } },
  { id: "warm", hex: "#ffc27a", kelvin: 2700, label: { fr: "Blanc chaud", en: "Warm white" } },
  { id: "neutral", hex: "#ffe6c7", kelvin: 4000, label: { fr: "Blanc neutre", en: "Neutral white" } },
  { id: "white", hex: "#f4f8ff", kelvin: 6500, label: { fr: "Blanc froid", en: "Cool white" } },
  { id: "yellow", hex: "#ffe03b", label: { fr: "Jaune", en: "Yellow" } },
  { id: "amber", hex: "#ffa62b", label: { fr: "Ambre", en: "Amber" } },
  { id: "orange", hex: "#ff7a1f", label: { fr: "Orange", en: "Orange" } },
  { id: "red", hex: "#ff3b3b", label: { fr: "Rouge", en: "Red" } },
  { id: "pink", hex: "#ff4fa0", label: { fr: "Rose", en: "Pink" } },
  { id: "fuchsia", hex: "#ff2fd0", label: { fr: "Fuchsia", en: "Fuchsia" } },
  { id: "purple", hex: "#b46bff", label: { fr: "Violet", en: "Purple" } },
  { id: "lavender", hex: "#cfa8ff", label: { fr: "Lavande", en: "Lavender" } },
  { id: "deepblue", hex: "#3d63ff", label: { fr: "Bleu profond", en: "Deep blue" } },
  { id: "blue", hex: "#4cc3ff", label: { fr: "Bleu glacier", en: "Ice blue" } },
  { id: "turquoise", hex: "#2fe6d6", label: { fr: "Turquoise", en: "Turquoise" } },
  { id: "green", hex: "#3dffa0", label: { fr: "Vert", en: "Green" } },
  { id: "lime", hex: "#b4ff3d", label: { fr: "Vert citron", en: "Lime" } },
] as const satisfies readonly Tube[];

export type TubeId = (typeof TUBES)[number]["id"];
/** a tube, the colour-changing tube ("rgb"), or any colour as "#rrggbb" */
export type NeonColor = TubeId | "rgb" | `#${string}`;

export const TUBE_IDS = TUBES.map((t) => t.id) as TubeId[];
/** the short row of presets shown first; the rest are in the full list */
export const PRESETS: TubeId[] = ["warm", "white", "pink", "red", "blue", "green", "purple", "amber"];
export const RGB = {
  id: "rgb" as const,
  label: { fr: "Multicolore (télécommande)", en: "Multicolour (remote)" },
  swatch: "conic-gradient(#ff3b3b, #ffd23b, #3dffa0, #4cc3ff, #b46bff, #ff3b3b)",
  /** what the colour-changing tube looks like on a still: its pink */
  hex: "#ff4fa0",
};

const byId = new Map<string, Tube>(TUBES.map((t) => [t.id, t]));
export const tube = (id: string): Tube | undefined => byId.get(id);
export const isTube = (v: string): v is TubeId => byId.has(v);
const HEX = /^#?([0-9a-f]{6})$/i;
export const isHex = (v: string) => HEX.test(v);

/** a colour from a link or a form: a tube id, "rgb", or six hex digits with or without "#"; anything else is null */
export function parseNeonColor(v: string | null | undefined): NeonColor | null {
  if (!v) return null;
  const s = v.trim().toLowerCase();
  if (s === "rgb" || isTube(s)) return s as NeonColor;
  const m = HEX.exec(s);
  if (!m) return null;
  const hex = `#${m[1]}` as const;
  // a hex that is exactly a tube's colour is that tube
  return TUBES.find((t) => t.hex === hex)?.id ?? hex;
}

/** the colour to draw: a tube's own colour, the hex itself, or the RGB tube's still colour */
export function neonHex(c: NeonColor): string {
  if (c === "rgb") return RGB.hex;
  return tube(c)?.hex ?? (isHex(c) ? `#${HEX.exec(c)![1].toLowerCase()}` : RGB.hex);
}

// --- colour maths ----------------------------------------------------------

const rgbOf = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, "0")).join("")}`;

/** OKLab: distances in it are close to how different two colours look */
function oklab(hex: string): [number, number, number] {
  const lin = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = rgbOf(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
const dist = (a: string, b: string) => {
  const [x, y] = [oklab(a), oklab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};

/** beyond this the nearest tube looks clearly different: the atelier adjusts the tint */
export const FAR = 0.08;

/** the real tube closest to a colour, how far it is, and whether it is far enough to say so */
export function nearestLed(c: NeonColor | string): { tube: Tube; distance: number; far: boolean } {
  const hex = c === "rgb" ? RGB.hex : isTube(c) ? tube(c)!.hex : isHex(c) ? `#${HEX.exec(c)![1]}` : RGB.hex;
  let best: Tube = TUBES[0], d = Infinity;
  for (const t of TUBES) {
    const x = dist(hex, t.hex);
    if (x < d) { d = x; best = t; }
  }
  return { tube: best, distance: d, far: d > FAR };
}

/** a point on the hue wheel (0-360) as a lit tube would show it: full colour, a little light */
export function hueHex(h: number): string {
  const hh = (((h % 360) + 360) % 360) / 60;
  const s = 1, l = 0.6;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  const [r, g, b] = hh < 1 ? [c, x, 0] : hh < 2 ? [x, c, 0] : hh < 3 ? [0, c, x] : hh < 4 ? [0, x, c] : hh < 5 ? [x, 0, c] : [c, 0, x];
  const m = l - c / 2;
  return toHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/** where a colour sits on the hue wheel (0-360) */
export function hueOf(c: NeonColor | string): number {
  const [r, g, b] = rgbOf(neonHex(c as NeonColor)).map((x) => x / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round(((h * 60) + 360) % 360);
}

/** what to call a colour: the tube's name, or "#hex" */
export function colorLabel(c: NeonColor, lang: "fr" | "en"): string {
  if (c === "rgb") return RGB.label[lang];
  return tube(c)?.label[lang] ?? neonHex(c).toUpperCase();
}
