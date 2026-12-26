// Showing an amount of money. Its own file so a price on a card does not pull the order code
// (zod, the design document, the studio's room data) into the browser (CON-352).

// Reuse the formatter across the visible and accessible prices on every card.
const formats: Partial<Record<"en" | "fr", Intl.NumberFormat>> = {};

/**
 * An amount in dirhams, rounded to the dirham: "1 200 DH" in French, "1,200 DH" in English. French
 * groups thousands with a narrow space (U+202F), which the site's text face draws 1.6 px wide on a
 * phone card: "1 890" read as "1890". A no-break space keeps the group visible and the number on
 * one line, as the filter chips and the quote PDF already write it; another keeps "DH" with its
 * number, where a narrow card would otherwise leave it alone on the next line.
 */
export const mad = (n: number, lang = "fr") => {
  const locale = lang === "en" ? "en" : "fr";
  const formatter = formats[locale] ??= new Intl.NumberFormat(locale === "en" ? "en-US" : "fr-FR");
  return `${formatter.format(Math.round(n)).replace(/\u202f/g, "\u00a0")}\u00a0DH`;
};
