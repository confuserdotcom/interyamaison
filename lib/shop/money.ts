// Showing an amount of money. Its own file so a price on a card does not pull the order code
// (zod, the design document, the studio's room data) into the browser (CON-352).

/**
 * An amount in dirhams, rounded to the dirham: "1 200 DH" in French, "1,200 DH" in English. French
 * groups thousands with a narrow space (U+202F), which the site's text face draws 1.6 px wide on a
 * phone card: "1 890" read as "1890". A no-break space keeps the group visible and the number on
 * one line, as the filter chips and the quote PDF already write it; another keeps "DH" with its
 * number, where a narrow card would otherwise leave it alone on the next line.
 * Written by hand: a whole number needs no Intl.NumberFormat, which a phone takes milliseconds to set up.
 */
export const mad = (n: number, lang = "fr") => {
  let rest = String(Math.round(n)), out = "";
  const least = rest[0] === "-" ? 4 : 3, gap = lang === "en" ? "," : "\u00a0";
  for (; rest.length > least; rest = rest.slice(0, -3)) out = gap + rest.slice(-3) + out;
  return `${rest}${out}\u00a0DH`;
};
