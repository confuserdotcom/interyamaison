import { WoodWall } from "@/components/boiserie/WoodWall";
import { offered } from "@/lib/boiserie";
import { getShopSettings } from "@/lib/shop/data";
import { wallOff } from "@/lib/shop/options";
import type { Locale } from "@/lib/site";
import { BeforeAfter } from "./BeforeAfter";
import { PieceLooks } from "./PieceLooks";
import { StyleLooks } from "./StyleLooks";
import { WoodTrio } from "./WoodTrio";

/** What the woodwork page adds under its list: the wall to compose first, then the pieces and the styles in pictures, before and after. The woods in pictures are on the home page only: the wall shows them too. */
export async function Woodwork({ lang }: { lang: Locale }) {
  const off = wallOff((await getShopSettings()).off);
  return (
    <>
      <WoodWall lang={lang} />
      <PieceLooks lang={lang} works={offered("work", off)} />
      <StyleLooks lang={lang} styles={offered("panel", off)} />
      <BeforeAfter lang={lang} pairs={["salon", "tv", "entree", "chambre", "dressing", "bain", "bureau", "commerce"]} />
      <WoodTrio lang={lang} />
    </>
  );
}
