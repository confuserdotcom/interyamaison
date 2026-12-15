/**
 * Whether next/image must skip the optimizer for this source.
 * The optimizer only serves local paths and the Supabase public bucket (next.config remotePatterns);
 * any other https URL (Admin accepts them) would break, and SVG is never optimized.
 */
export function skipOptimizer(src: string): boolean {
  if (/\.svg(\?|$)/i.test(src)) return true;
  if (src.startsWith("/") && !src.startsWith("//")) return false;
  try {
    const u = new URL(src);
    return !(u.protocol === "https:" && /^[^.]+(\.[^.]+)*\.supabase\.co$/i.test(u.hostname) && u.pathname.startsWith("/storage/v1/object/public/"));
  } catch {
    return true;
  }
}

/** the widths next/image makes (next.config.ts images.deviceSizes, then Next's default imageSizes) */
export const DEVICE_SIZES = [390, 640, 828, 1080, 1440, 1920, 2400];
const ALL_SIZES = [16, 32, 48, 64, 96, 128, 256, 384, ...DEVICE_SIZES];

/**
 * The address the browser will ask for when this picture is shown `cssWidth` pixels wide: the
 * smallest width next/image offers that covers it at the screen's density, as the browser picks
 * from the srcset. Used to fetch the next picture early (on hover or focus of a choice), so the
 * swap shows a picture already in the cache. The quality is Pic's (78).
 */
export function optimizedUrl(src: string, cssWidth: number, dpr = 1, quality = 78): string {
  if (skipOptimizer(src)) return src;
  const need = cssWidth * dpr;
  const w = ALL_SIZES.find((s) => s >= need) ?? ALL_SIZES[ALL_SIZES.length - 1];
  return `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=${quality}`;
}
