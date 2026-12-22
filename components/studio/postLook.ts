/**
 * The finishing chain's settings, shared by the screen (Post.tsx) and the download (exportImage.ts),
 * so the file matches the view. On their own, without the effect code: the studio's first chunk
 * carries them, the effects come later and only where the step draws them (CON-355).
 */
import type { Grade } from "@/lib/grade";

export const POST = {
  ao: { aoRadius: 0.45, distanceFalloff: 0.6, intensity: 2.2, color: "#2a2018" },
  bloom: { mipmapBlur: true, luminanceThreshold: 1.6, luminanceSmoothing: 0.3, intensity: 0.7, radius: 0.7 },
  vignette: { offset: 0.32, darkness: 0.42 },
} as const;
/** The room's grade at the moment of the export */
export type Look = { grade: Grade };
