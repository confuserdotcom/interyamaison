// Showing an amount of money. Its own file so a price on a card does not pull the order code
// (zod, the design document, the studio's room data) into the browser (CON-352).

/** an amount in dirhams, rounded to the dirham: "1 200 DH" in French, "1,200 DH" in English */
export const mad = (n: number, lang = "fr") => `${new Intl.NumberFormat(lang === "en" ? "en-US" : "fr-FR").format(Math.round(n))} DH`;
