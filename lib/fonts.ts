import localFont from "next/font/local";

// Latin-only files kept in app/fonts: one @font-face per face instead of one per
// Google character set (CSS budget). French and English need nothing more.
// display: one static weight, so the page preloads a single display file (perf budget, docs/DESIGN.md)
export const display = localFont({
  src: "../app/fonts/bodoni-moda-500-latin.woff2", weight: "500", style: "normal",
  variable: "--font-display", display: "swap", adjustFontFallback: "Times New Roman",
});
export const text = localFont({
  src: "../app/fonts/inter-tight-latin.woff2", weight: "100 900", style: "normal",
  variable: "--font-text", display: "swap", adjustFontFallback: "Arial",
});
// admin only, keeps its original text face; not preloaded, or every public page would fetch it too
const adminText = localFont({
  src: "../app/fonts/manrope-latin.woff2", weight: "200 800", style: "normal",
  variable: "--font-text", adjustFontFallback: "Arial", preload: false,
});

/** The two public typefaces, as CSS variables on <html>. */
export const fontVars = `${display.variable} ${text.variable}`;
/** Admin: Manrope as --font-text, and the display face for its wordmark. */
export const adminFontVars = `${display.variable} ${adminText.variable}`;
