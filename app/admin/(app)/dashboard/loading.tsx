"use client";
import { useT } from "@/app/admin/Providers";

/** the dashboard while its figures are added up: six tiles and two cards, where they will land */
export default function Loading() {
  const t = useT();
  return (
    <div className="skel" role="status" aria-live="polite" data-loading>
      <span className="sr-only">{t("Chargement…")}</span>
      <div className="skel-head" aria-hidden="true"><span className="skel-bar skel-title" /><span className="skel-bar skel-btn" /></div>
      <div className="figures" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <span key={i} className="skel-bar skel-tile" />)}</div>
      <div className="dash-two" aria-hidden="true">{[0, 1].map((i) => <span key={i} className="skel-bar skel-panel" />)}</div>
    </div>
  );
}
