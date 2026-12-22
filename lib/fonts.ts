import localFont from "next/font/local";

// Latin-only files kept in app/fonts: one @font-face per face instead of one per
// Google character set (CSS budget). French and English need nothing more.
// display: one static weight, so the page preloads a single display file (perf budget, docs/DESIGN.md)
export const display = localFont({
  src: "../app/fonts/bodoni-moda-500-latin.woff2", weight: "500", style: "normal",
  variable: "--font-display", display: "swap", adjustFontFallback: "Times New Roman",
});
// text: the variable file cut to the weights the site uses, 400 to 700 (45 KB down to 34 KB, CON-380)
export const text = localFont({
  src: "../app/fonts/inter-tight-latin.woff2", weight: "400 700", style: "normal",
  variable: "--font-text", display: "swap", adjustFontFallback: "Arial",
});
/** The two public typefaces, as CSS variables on <html>. */
export const fontVars = `${display.variable} ${text.variable}`;
