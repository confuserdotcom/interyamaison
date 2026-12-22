import type { CategoryId } from "@/lib/shop/catalog";
import { clipsFor } from "@/lib/shop/clips";
import type { Locale } from "@/lib/site";
import { QuietClip } from "./QuietClip";

/**
 * The atelier at work, under the gallery (CON-390). Renders nothing while the category has no clip
 * (lib/shop/clips.ts), so the page never shows an empty frame.
 */
export function AtelierClips({ category, lang }: { category: CategoryId; lang: Locale }) {
  const clips = clipsFor(category);
  if (!clips.length) return null;
  return (
    <section className="wrap pdp-clips" data-clips aria-label={lang === "fr" ? "À l’atelier" : "In the atelier"}>
      {clips.map((c) => <QuietClip key={c.video} clip={c} lang={lang} />)}
    </section>
  );
}
