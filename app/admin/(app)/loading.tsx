"use client";
import { useT } from "@/app/admin/Providers";

/**
 * Shown the instant a page in the back office is opened, while the server prepares it.
 * Prefetched with the links, so a click answers at once; the bars stay invisible for the
 * first 300 ms (most pages are ready by then), so a fast page never flashes a skeleton.
 */
export default function Loading() {
  const t = useT();
  return (
    <div className="skel" role="status" aria-live="polite" data-loading>
      <span className="sr-only">{t("Chargement…")}</span>
      <div className="skel-head" aria-hidden="true"><span className="skel-bar skel-title" /><span className="skel-bar skel-btn" /></div>
      <div className="skel-rows" aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => <span key={i} className="skel-bar skel-row" />)}
      </div>
    </div>
  );
}
