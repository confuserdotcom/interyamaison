import { Cormorant_Garamond, Manrope, Shantell_Sans } from "next/font/google";

const display = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], variable: "--font-display" });
const text = Manrope({ subsets: ["latin"], variable: "--font-text" });
const hand = Shantell_Sans({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-hand" });

/** The three typefaces, as CSS variables on <html>. */
export const fontVars = `${display.variable} ${text.variable} ${hand.variable}`;
