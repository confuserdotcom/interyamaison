import localFont from "next/font/local";
import type { NeonFont } from "@/lib/neon/fonts";

// The neon letterings (lib/neon/fonts.ts). Open Font Licence, see app/fonts/README.md. Not
// preloaded: a browser fetches one only when a page writes with it.
const script = localFont({ src: "../../app/fonts/neon/damion-latin.woff2", preload: false, display: "swap", adjustFontFallback: false });
const signature = localFont({ src: "../../app/fonts/neon/oooh-baby-latin.woff2", preload: false, display: "swap", adjustFontFallback: false });
const loop = localFont({ src: "../../app/fonts/neon/sacramento-latin.woff2", preload: false, display: "swap", adjustFontFallback: false });
const romance = localFont({ src: "../../app/fonts/neon/meow-script-latin.woff2", preload: false, display: "swap", adjustFontFallback: false });
const retro = localFont({ src: "../../app/fonts/neon/grand-hotel-latin.woff2", preload: false, display: "swap", adjustFontFallback: false });
const natural = localFont({ src: "../../app/fonts/neon/nothing-you-could-do-latin.woff2", preload: false, display: "swap", adjustFontFallback: false });
const sans = localFont({ src: "../../app/fonts/neon/quicksand-300-latin.woff2", weight: "300", preload: false, display: "swap", adjustFontFallback: false });
const serif = localFont({ src: "../../app/fonts/neon/poiret-one-latin.woff2", preload: false, display: "swap", adjustFontFallback: false });
const arabic = localFont({ src: "../../app/fonts/neon/playpen-sans-arabic.woff2", preload: false, display: "swap", adjustFontFallback: false });
const ruqaa = localFont({ src: "../../app/fonts/neon/aref-ruqaa-arabic.woff2", preload: false, display: "swap", adjustFontFallback: false });

const plain = sans.style.fontFamily;
/** CSS font families, the lettering first; Latin letters in an Arabic one fall back to the plain round hand */
export const NEON_FAMILY: Record<NeonFont, string> = {
  script: `${script.style.fontFamily}, cursive`,
  signature: `${signature.style.fontFamily}, cursive`,
  loop: `${loop.style.fontFamily}, cursive`,
  romance: `${romance.style.fontFamily}, cursive`,
  retro: `${retro.style.fontFamily}, cursive`,
  natural: `${natural.style.fontFamily}, cursive`,
  sans: `${plain}, sans-serif`,
  serif: `${serif.style.fontFamily}, sans-serif`,
  arabic: `${arabic.style.fontFamily}, ${plain}, sans-serif`,
  ruqaa: `${ruqaa.style.fontFamily}, ${plain}, serif`,
};
/** the CSS `font` value for a canvas or an element */
export const neonCssFont = (f: NeonFont, size: string) => `${f === "sans" ? 300 : 400} ${size} ${NEON_FAMILY[f]}`;
