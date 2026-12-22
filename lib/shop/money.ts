// Showing an amount of money. Its own file so a price on a card does not pull the order code
// (zod, the design document, the studio's room data) into the browser (CON-352).

/**
 * An amount in dirhams, rounded to the dirham: "1 200 DH" in French, "1,200 DH" in English. French
 * groups thousands with a narrow space (U+202F), which the site's text face draws 1.6 px wide on a
 * phone card: "1 890" read as "1890". A no-break space keeps the group visible and the number on
 * one line, as the filter chips and the quote PDF already write it; another keeps "DH" with its
 * number, where a narrow card would otherwise leave it alone on the next line.
 */
export const mad = (n: number, lang = "fr") => `${new Intl.NumberFormat(lang === "en" ? "en-US" : "fr-FR").format(Math.round(n)).replace(/\u202f/g, "\u00a0")}\u00a0DH`;
