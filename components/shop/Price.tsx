import { mad } from "@/lib/shop/money";
import { percentOff } from "@/lib/shop/promotions";
import type { Locale } from "@/lib/site";

/**
 * One way to show a price everywhere on the public site (CON-81). With a promotion: the list price
 * struck through, the new price and a badge, and screen readers hear "was X, now Y". `was` is always
 * the list price priceFor returned, never a number typed somewhere else.
 */
export function Price({ unit, was, lang, approx = false, shown, className = "" }: {
  /** the price to pay (after any promotion); 0 is a piece the atelier quotes (onQuote) */
  unit: number;
  /** the list price, when a promotion lowered it */
  was?: number;
  lang: Locale;
  /** an estimate: "≈ " in front */
  approx?: boolean;
  /** the number to draw, when it animates toward `unit` (the studio); readers always hear `unit` */
  shown?: number;
  className?: string;
}) {
  if (!unit && !was) return <span className={`price price--quote ${className}`}>{lang === "fr" ? "Sur devis" : "On quote"}</span>;
  const a = approx ? "≈ " : "";
  const now = `${a}${mad(unit, lang)}`;
  // readers hear one sentence, never the moving number: the drawn price is hidden from them
  if (!was || was <= unit) {
    return <span className={`price ${className}`}><span className="sr-only">{now}</span><span aria-hidden="true">{a}{mad(shown ?? unit, lang)}</span></span>;
  }
  const pct = percentOff(was, unit);
  const said = lang === "fr" ? `avant ${mad(was, lang)}, maintenant ${now}` : `was ${mad(was, lang)}, now ${now}`;
  return (
    <span className={`price price--deal ${className}`} data-was={was}>
      <span className="sr-only">{said}</span>
      <span aria-hidden="true">
        <s className="price-was">{mad(was, lang)}</s>{" "}
        <span className="price-now">{a}{mad(shown ?? unit, lang)}</span>
        {pct > 0 && <>{" "}<span className="price-badge">{lang === "fr" ? `−${pct} %` : `−${pct}%`}</span></>}
      </span>
    </span>
  );
}
