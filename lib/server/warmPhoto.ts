import "server-only";
import { DEVICE_SIZES, skipOptimizer } from "@/lib/imageSrc";
import { SITE_URL } from "@/lib/site";

/**
 * A photo just uploaded in the admin is resized now, not by the first visitor (CON-379). Vercel
 * resizes each /_next/image size the first time it is asked for: measured on live, that first ask
 * waits 300 to 400 ms more than the next (docs/perf/2026-12-21-con-379.md).
 *
 * The widths a phone or a desktop asks for (DEVICE_SIZES up to 1920; 2400 only on screens wider
 * than any client's), at Pic's quality, in AVIF: every browser our clients use takes it. Six
 * transformations per photo, out of the plan's monthly allowance; a size already cached costs none.
 */
export const WARM_WIDTHS = DEVICE_SIZES.filter((w) => w <= 1920);

export function warmUrls(src: string, site = SITE_URL): string[] {
  if (skipOptimizer(src)) return [];
  return WARM_WIDTHS.map((w) => `${site}/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=78`);
}

/** best effort, after the answer is sent: a failure is logged, never shown to the person */
export async function warmPhoto(src: string): Promise<void> {
  // only the live site: a preview's own cache is thrown away, and local work has no optimizer cache
  if (process.env.VERCEL_ENV !== "production") return;
  for (const u of warmUrls(src)) {
    const r = await fetch(u, { headers: { accept: "image/avif,image/webp,*/*" } }).catch((e: unknown) => e);
    if (!(r instanceof Response) || !r.ok) console.warn("[warmPhoto]", r instanceof Response ? r.status : String(r), u);
    else await r.arrayBuffer();
  }
}
