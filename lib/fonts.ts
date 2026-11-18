import { Cormorant_Garamond, Manrope, Shantell_Sans } from "next/font/google";

const display = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], variable: "--font-display" });
const text = Manrope({ subsets: ["latin"], variable: "--font-text" });
// the handwriting only dresses small notes: it arrives after the headings instead of competing with them
const hand = Shantell_Sans({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-hand", preload: false });

/** The three typefaces, as CSS variables on <html>. */
export const fontVars = `${display.variable} ${text.variable} ${hand.variable}`;
