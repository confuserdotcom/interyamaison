import { Bodoni_Moda, Inter_Tight, Manrope } from "next/font/google";

// display: one static weight, latin only, so the page preloads a single display file (perf budget, docs/DESIGN.md)
export const display = Bodoni_Moda({ subsets: ["latin"], weight: "500", style: "normal", variable: "--font-display", display: "swap", adjustFontFallback: true });
export const text = Inter_Tight({ subsets: ["latin"], variable: "--font-text", display: "swap" });
// admin only, keeps its original text face; never loaded on public pages
const adminText = Manrope({ subsets: ["latin"], variable: "--font-text" });

/** The two public typefaces, as CSS variables on <html>. */
export const fontVars = `${display.variable} ${text.variable}`;
/** Admin: Manrope as --font-text, and the display face for its wordmark. */
export const adminFontVars = `${display.variable} ${adminText.variable}`;
