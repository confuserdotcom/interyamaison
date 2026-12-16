"use client";
import { usePathname } from "next/navigation";

/**
 * The quiet shape of a public page, shown the instant a visitor opens one while the server
 * prepares it (CON-197). Plaster-coloured blocks where the photos and text will be: no
 * spinner, no shimmer. It stays invisible for the first 300 ms, so a fast page never flashes it.
 * The page's own header comes with the page; here a hairline bar holds its place.
 */
export function PageSkeleton({ shape }: { shape: "catalogue" | "product" }) {
  const en = usePathname()?.startsWith("/en");
  return (
    <div className={`page-skel page-skel--${shape}`} role="status" aria-live="polite" data-loading>
      <span className="sr-only">{en ? "Loading…" : "Chargement…"}</span>
      <div className="page-skel-head" aria-hidden="true" />
      {shape === "catalogue" && (
        <div aria-hidden="true">
          <div className="page-skel-hero" />
          <div className="wrap page-skel-grid">
            {Array.from({ length: 6 }, (_, i) => <div key={i}><span className="page-skel-block page-skel-card" /><span className="page-skel-line" /><span className="page-skel-line page-skel-line--short" /></div>)}
          </div>
        </div>
      )}
      {shape === "product" && (
        <div className="wrap page-skel-split" aria-hidden="true">
          <span className="page-skel-block page-skel-photo" />
          <div><span className="page-skel-line page-skel-line--title" /><span className="page-skel-line" /><span className="page-skel-line page-skel-line--short" /><span className="page-skel-block page-skel-buy" /></div>
        </div>
      )}
    </div>
  );
}
