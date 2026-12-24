import { Pic } from "@/components/site/Pic";
import { WOOD_LOOKS } from "@/lib/looks";
import type { Locale } from "@/lib/site";
import "./looks.css";

/** Three more pieces of woodwork, edge to edge, on the woodwork page. */
export function WoodTrio({ lang }: { lang: Locale }) {
  const ai = lang === "fr" ? "illustration générée par IA" : "AI-generated illustration";
  return (
    <div className="looks-trio">
      {WOOD_LOOKS.map((l) => <Pic key={l.src} src={l.src} alt={`${l.alt[lang]} (${ai})`} w={895} h={1120} sizes="(min-width:700px) 34vw, 78vw" />)}
    </div>
  );
}
