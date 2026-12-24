import { WoodWall } from "@/components/boiserie/WoodWall";
import { offered } from "@/lib/boiserie";
import { getShopSettings } from "@/lib/shop/data";
import { wallOff } from "@/lib/shop/options";
import type { Locale } from "@/lib/site";
import { BeforeAfter } from "./BeforeAfter";
import { PieceLooks } from "./PieceLooks";
import { StyleLooks } from "./StyleLooks";
import { WoodLooks } from "./WoodLooks";
import { WoodTrio } from "./WoodTrio";

/** What the woodwork page adds under its list: the pieces, the styles and the woods in pictures, the wall to compose, before and after. */
export async function Woodwork({ lang }: { lang: Locale }) {
  const off = wallOff((await getShopSettings()).off);
  return (
    <>
      <PieceLooks lang={lang} works={offered("work", off)} />
      <WoodWall lang={lang} />
      <StyleLooks lang={lang} styles={offered("panel", off)} />
      <WoodLooks lang={lang} />
      <BeforeAfter lang={lang} pairs={["salon", "tv", "entree", "chambre", "dressing", "bain", "bureau", "commerce"]} />
      <WoodTrio lang={lang} />
    </>
  );
}
