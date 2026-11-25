import { Instrument_Serif, Inter_Tight, Manrope } from "next/font/google";

export const display = Instrument_Serif({ subsets: ["latin", "latin-ext"], weight: "400", style: ["normal", "italic"], variable: "--font-display", display: "swap" });
export const text = Inter_Tight({ subsets: ["latin", "latin-ext"], variable: "--font-text", display: "swap" });
// admin only: not preloaded on public pages
const adminText = Manrope({ subsets: ["latin"], variable: "--font-admin", preload: false });

/** The two public typefaces, as CSS variables on <html>. */
export const fontVars = `${display.variable} ${text.variable}`;
/** Admin keeps --font-text (and the display face for its wordmark); Manrope is available as --font-admin. */
export const adminFontVars = `${display.variable} ${text.variable} ${adminText.variable}`;
