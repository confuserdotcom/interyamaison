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
