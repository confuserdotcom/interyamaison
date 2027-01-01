/**
 * The quality step a device starts on (lib/quality.ts), guessed from what the browser
 * says about it before the first frame, so a slow phone does not stutter its way down
 * and a fast desktop does not wait to step up. The frame-rate monitor still moves it
 * afterwards. Pure, so the table of real graphics chips is tested.
 */

export type Device = {
  /** the unmasked renderer string (WEBGL_debug_renderer_info), or "" when hidden */
  gpu: string;
  /** navigator.hardwareConcurrency, 0 if unknown */
  cores: number;
  /** navigator.deviceMemory in GB, 0 if unknown (Safari, Firefox) */
  memory: number;
  /** a touch screen as the main input: a phone or a tablet */
  touch: boolean;
};

/** Chips that cannot hold the full room at a steady frame rate. */
const WEAK = [
  /swiftshader|llvmpipe|software/i,
  /mali-(t\d|g[0-5]\d\b|g31|g51|g52|g57)/i,
  /adreno[^\d]*([3-5]\d\d|6[0-1]\d)\b/i,
  /powervr/i,
  /intel.*\b(hd graphics|uhd graphics)\b(?!.*xe)/i,
  /intel.*\biris\b(?!.*xe)/i,
  // the graphics built into AMD processors: "Radeon(TM) Graphics", Vega, R2 to R7
  /radeon(\(tm\))? (graphics|vega|r[2-7]\b)/i,
  /geforce (gt |mx1|9\d\dm|8\d\dm|7\d\dm|6\d\dm)/i,
  /microsoft basic render/i,
  /apple a(9|10|11|12)\b/i,
];

/** No graphics card at work: the processor draws the 3D itself (a blocked driver, a remote desktop, CI). */
export const drawnInSoftware = (gpu: string) => /swiftshader|llvmpipe|softpipe|software|microsoft basic render/i.test(gpu);

/** Chips with power to spare on a desktop or laptop. */
const STRONG = [/nvidia|geforce|rtx|quadro/i, /radeon (rx|pro)|radeon\(tm\) rx/i, /apple m\d/i];

export function startTier({ gpu, cores, memory, touch }: Device): 0 | 1 | 2 {
  if (WEAK.some((r) => r.test(gpu))) return 0;
  if (memory > 0 && memory <= (touch ? 3 : 4)) return 0;
  // Macs aside ("Apple"), a computer with four threads or fewer is an old or a cheap one
  if (cores > 0 && cores <= 4 && (touch || !/apple/i.test(gpu))) return 0;
  // a phone or tablet never starts on the top step: battery and heat
  if (touch) return 1;
  if (STRONG.some((r) => r.test(gpu))) return 2;
  // Safari hides the chip behind "Apple GPU": on a Mac without touch that is an M-series
  if (/apple gpu/i.test(gpu)) return 2;
  return 1;
}

/** Reads the device from a live WebGL context and the navigator. */
export function readDevice(gl: WebGLRenderingContext | WebGL2RenderingContext): Device {
  let gpu = "";
  try {
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
  } catch { /* hidden: the guess falls back on the other signs */ }
  const nav = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { deviceMemory?: number });
  const touch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  return { gpu, cores: nav?.hardwareConcurrency ?? 0, memory: nav?.deviceMemory ?? 0, touch };
}
