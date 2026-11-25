import { Instrument_Serif, Inter_Tight, Manrope } from "next/font/google";

export const display = Instrument_Serif({ subsets: ["latin", "latin-ext"], weight: "400", style: ["normal", "italic"], variable: "--font-display", display: "swap" });
export const text = Inter_Tight({ subsets: ["latin", "latin-ext"], variable: "--font-text", display: "swap" });
// admin only, keeps its original text face; never loaded on public pages
const adminText = Manrope({ subsets: ["latin"], variable: "--font-text" });

/** The two public typefaces, as CSS variables on <html>. */
export const fontVars = `${display.variable} ${text.variable}`;
/** Admin: Manrope as --font-text, and the display face for its wordmark. */
export const adminFontVars = `${display.variable} ${adminText.variable}`;
