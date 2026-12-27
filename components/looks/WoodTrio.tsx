import { Pic } from "@/components/site/Pic";
import { WOOD_LOOKS } from "@/lib/looks";
import type { Locale } from "@/lib/site";
import "./looks.css";

/** Three more pieces of woodwork, edge to edge, on the woodwork page. */
export function WoodTrio({ lang }: { lang: Locale }) {
  return (
    <div className="looks-trio" role="region" tabIndex={0} aria-label={lang === "fr" ? "Détails de boiserie" : "Woodwork details"}>
      {WOOD_LOOKS.map((l) => <Pic lighting={l.src.slice("/ambiance/".length, -".webp".length)} key={l.src} src={l.src} alt={l.alt[lang]} w={895} h={1120} sizes="(min-width:700px) 34vw, 78vw" />)}
    </div>
  );
}
