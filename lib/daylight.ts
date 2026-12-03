/**
 * The light in the room at a time of day. The sun comes in through the window on the far
 * wall (behind the camera), low and warm in the morning and at golden hour, high and white at
 * midday, gone in the evening, when the lamps and the LEDs carry the room. Pure, so it is
 * tested; components/studio/Scene.tsx turns it into lights, and rooms.tsx paints the sky in
 * the window with it.
 */

/** The five moments offered in the view, in hours. */
export const MOMENTS = [
  { id: "morning", hour: 8.5 },
  { id: "noon", hour: 13 },
  { id: "golden", hour: 18.5 },
  { id: "evening", hour: 20.5 },
  { id: "night", hour: 23 },
] as const;
export type MomentId = (typeof MOMENTS)[number]["id"];

export const DAY_HOUR = 13;
/** where a view that only knew "evening" (the old switch) lands */
export const EVENING_HOUR = 20.5;
export const HOUR_RANGE = [7, 23] as const;

/** hours: when the sun clears the horizon and when it sets */
const RISE = 6.5, SET = 19.6;
/** degrees, the sun's height at midday */
const NOON_ELEVATION = 62;

export type Daylight = {
  /** degrees above the horizon; ≤ 0 at night */
  elevation: number;
  /** a unit vector from the room towards the sun (the window is at +z) */
  sunDir: [number, number, number];
  sunColor: string;
  /** multiplier on the room's sun, 0 at night */
  sun: number;
  /** what the window shows */
  sky: string;
  /** how bright the sky in the window reads, 0..1.4 (above 1 it may bloom a little at midday) */
  skyGlow: number;
  /** multiplier on the ambient and fill light that bounces in from the sky */
  ambient: number;
  ambientColor: string;
  /** multiplier on the studio lights only seen in reflections */
  env: number;
  /** 0..1, how far the lamps are lit */
  lamps: number;
  /** the LEDs read as in the evening: they then carry the room */
  evening: boolean;
  /** 0 through the blue hour, 1 deep in the night: the sky goes black and the LEDs carry the room alone */
  night: number;
  /** how dark the sun's shadow falls, 0..1: never black, the room's bounce fills it */
  shadowDark: number;
  /** how soft its edge is, as a blur radius in cm on the floor: a low sun through the window blurs more */
  shadowSoft: number;
};

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const smooth = (a: number, b: number, t: number) => {
  const k = clamp01((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};

type RGB = [number, number, number];
const hex = (c: string): RGB => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as RGB;
const toHex = (c: RGB) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
/** blends colours along stops [t, colour], t rising */
function ramp(stops: [number, string][], t: number): string {
  if (t <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [t1, c1] = stops[i];
    if (t <= t1) {
      const [t0, c0] = stops[i - 1];
      const k = (t - t0) / (t1 - t0);
      const a = hex(c0), b = hex(c1);
      return toHex([0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * k) as RGB);
    }
  }
  return stops[stops.length - 1][1];
}

/** The sun's height in degrees at an hour: a half sine between rise and set, below 0 outside. */
export function elevation(hour: number): number {
  const t = (hour - RISE) / (SET - RISE);
  return NOON_ELEVATION * Math.sin(Math.PI * t);
}

export function daylight(hourIn: number): Daylight {
  const hour = Math.min(HOUR_RANGE[1], Math.max(HOUR_RANGE[0], Number.isFinite(hourIn) ? hourIn : DAY_HOUR));
  const el = elevation(hour);
  const e = (Math.max(0, el) * Math.PI) / 180;
  // across the day the sun swings from the left of the window to its right
  const t = clamp01((hour - RISE) / (SET - RISE));
  const swing = -Math.cos(Math.PI * t) * 0.75;
  const flat = Math.cos(e);
  const sunDir: [number, number, number] = [swing * flat, Math.sin(Math.max(e, 0.05)), Math.sqrt(Math.max(0, 1 - swing * swing)) * flat];
  const n = Math.hypot(...sunDir);
  sunDir[0] /= n; sunDir[1] /= n; sunDir[2] /= n;
  // a low sun is weaker and warmer; it fades out over the last degrees before setting
  const up = smooth(-2, 10, el);
  const sun = up * (0.55 + 0.45 * Math.sin(e));
  const sunColor = ramp([[0, "#ff9a52"], [6, "#ffb877"], [18, "#ffe2bd"], [40, "#fff4e6"]], el);
  // after sunset the blue hour keeps a deep blue sky; by night it has gone black
  const night = smooth(-16, -34, el);
  const sky = el > 0
    ? ramp([[0, "#f2a46e"], [8, "#f6cfa0"], [22, "#dce9f2"], [45, "#cfe3f2"]], el)
    : ramp([[-36, "#06080f"], [-26, "#0c1222"], [-14, "#22335e"], [-6, "#3a4d80"], [0, "#7a6a80"]], el);
  const skyGlow = el > 0 ? 0.7 + 0.7 * Math.sin(e) : 0.9 - 0.55 * night;
  const ambient = 0.42 + 0.58 * smooth(-8, 20, el) - 0.2 * night;
  const ambientColor = ramp([[-30, "#ffd6a6"], [-10, "#ffe2bd"], [0, "#ffe6c4"], [15, "#fff3e4"], [40, "#ffffff"]], el);
  const env = 0.38 + 0.62 * smooth(-6, 15, el) - 0.16 * night;
  // the lamps come on as the light goes, and in the early morning
  const lamps = Math.max(smooth(4, -3, el), hour < RISE + 0.75 ? smooth(RISE + 1, RISE, hour) : 0);
  // a high sun casts a firmer, shorter shadow; a low one a longer, fainter, softer one
  const high = smooth(5, 55, el);
  const shadowDark = 0.42 + 0.2 * high;
  const shadowSoft = 5 - 2.5 * high;
  return { elevation: el, sunDir, sunColor, sun, sky, skyGlow, ambient, ambientColor, env, lamps, evening: lamps > 0.5, night, shadowDark, shadowSoft };
}

/** The moment nearest an hour, for the view's buttons. */
export function momentOf(hour: number): MomentId {
  let best: (typeof MOMENTS)[number] = MOMENTS[0];
  for (const m of MOMENTS) if (Math.abs(m.hour - hour) < Math.abs(best.hour - hour)) best = m;
  return best.id;
}

export const hourOf = (id: MomentId) => MOMENTS.find((m) => m.id === id)?.hour ?? DAY_HOUR;

/**
 * Where the sun through the window lands on the floor: the window (x0..x1 across, y0..y1 up,
 * on the far wall at z = D) cast along the sun, clipped to the floor (|x| ≤ W/2, 0 ≤ z ≤ D).
 * Corners as [x, z], in order; empty when the sun is down or misses the floor.
 */
export function sunPatch(
  win: { x0: number; x1: number; y0: number; y1: number },
  room: { W: number; D: number },
  sunDir: readonly [number, number, number],
): [number, number][] {
  const [sx, sy, sz] = sunDir;
  if (sy <= 0.02 || sz <= 0.02) return [];
  const land = (x: number, y: number): [number, number] => [x - (sx * y) / sy, room.D - (sz * y) / sy];
  let poly: [number, number][] = [land(win.x0, win.y0), land(win.x1, win.y0), land(win.x1, win.y1), land(win.x0, win.y1)];
  // Sutherland–Hodgman against the floor's four edges
  const edges: [(p: [number, number]) => number][] = [
    [(p) => p[0] + room.W / 2],
    [(p) => room.W / 2 - p[0]],
    [(p) => p[1]],
    [(p) => room.D - p[1]],
  ];
  for (const [inside] of edges) {
    const out: [number, number][] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const da = inside(a), db = inside(b);
      if (da >= 0) out.push(a);
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    poly = out;
    if (poly.length < 3) return [];
  }
  return poly;
}
