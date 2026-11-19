import "server-only";
import path from "node:path";
import { Font } from "@react-pdf/renderer";

/** the atelier's two typefaces, registered once for every PDF */
const dir = path.join(process.cwd(), "lib/pdf/fonts");
let registered = false;
export function fonts() {
  if (registered) return;
  Font.register({ family: "Cormorant", fonts: [
    { src: path.join(dir, "CormorantGaramond-500.ttf"), fontWeight: 500 },
    { src: path.join(dir, "CormorantGaramond-600.ttf"), fontWeight: 600 },
  ] });
  Font.register({ family: "Manrope", fonts: [
    { src: path.join(dir, "Manrope-400.ttf"), fontWeight: 400 },
    { src: path.join(dir, "Manrope-600.ttf"), fontWeight: 600 },
  ] });
  // words are never cut with a hyphen in a quote
  Font.registerHyphenationCallback((w) => [w]);
  registered = true;
}
