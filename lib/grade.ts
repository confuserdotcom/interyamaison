/**
 * The colour grade of each room: the last touch a photographer gives an interior shot,
 * a little warmth, a soft contrast curve, slightly quieter colour and lifted blacks so
 * shadows read as air, not as holes. Pure: `lutData` fills the 3D lookup table the
 * studio's post pass applies (components/studio/Scene.tsx and exportImage.ts), so the
 * screen and the downloaded image are graded the same way.
 */
import type { RoomId } from "./rooms";

export type Grade = {
  /** -1..1: towards amber (positive) or blue */
  warmth: number;
  /** 0 is flat; a gentle S-curve around mid grey above 0 */
  contrast: number;
  /** 1 leaves colour as it is; below 1 quietens it */
  saturation: number;
  /** 0..0.1, raises the blacks */
  lift: number;
};

export const NEUTRAL: Grade = { warmth: 0, contrast: 0, saturation: 1, lift: 0 };

export const GRADES: Record<RoomId, Grade> = {
  living: { warmth: 0.18, contrast: 0.12, saturation: 0.92, lift: 0.025 },
  hall: { warmth: 0.14, contrast: 0.1, saturation: 0.9, lift: 0.03 },
  bath: { warmth: -0.04, contrast: 0.1, saturation: 0.9, lift: 0.03 },
  bedroom: { warmth: 0.22, contrast: 0.08, saturation: 0.9, lift: 0.035 },
  office: { warmth: 0.08, contrast: 0.12, saturation: 0.9, lift: 0.025 },
  salon: { warmth: 0.06, contrast: 0.14, saturation: 0.95, lift: 0.02 },
  shop: { warmth: 0.04, contrast: 0.14, saturation: 0.94, lift: 0.02 },
};

/** the evening makes everything warmer still, and the contrast softer */
export function gradeAt(room: RoomId, evening: boolean): Grade {
  const g = GRADES[room] ?? NEUTRAL;
  return evening ? { ...g, warmth: Math.min(1, g.warmth + 0.12), contrast: g.contrast * 0.7 } : g;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** One colour, 0..1 per channel, through a grade. */
export function gradeColor([r, g, b]: [number, number, number], { warmth, contrast, saturation, lift }: Grade): [number, number, number] {
  // warmth: red up, blue down, by at most 6 %
  let c: [number, number, number] = [r * (1 + 0.06 * warmth), g * (1 + 0.015 * warmth), b * (1 - 0.06 * warmth)];
  // saturation around the colour's own luma
  const y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  c = c.map((v) => y + (v - y) * saturation) as typeof c;
  // a smooth S-curve that leaves 0, 0.5 and 1 where they are
  c = c.map((v) => {
    const x = clamp01(v);
    const s = x * x * (3 - 2 * x);
    return x + (s - x) * contrast;
  }) as typeof c;
  // lift: blacks up, white kept
  return c.map((v) => clamp01(lift + v * (1 - lift))) as typeof c;
}

/** RGBA floats for a `size`³ lookup table, red fastest, the layout postprocessing's LookupTexture reads. */
export function lutData(grade: Grade, size = 16): Float32Array {
  const data = new Float32Array(size ** 3 * 4);
  const s = 1 / (size - 1);
  for (let b = 0; b < size; b++)
    for (let g = 0; g < size; g++)
      for (let r = 0; r < size; r++) {
        const i = (r + g * size + b * size * size) * 4;
        const [R, G, B] = gradeColor([r * s, g * s, b * s], grade);
        data[i] = R; data[i + 1] = G; data[i + 2] = B; data[i + 3] = 1;
      }
  return data;
}
