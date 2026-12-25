import Link from "@/components/site/Link";
import { Pic } from "@/components/site/Pic";
import { type Product, onQuote, productUrl } from "@/lib/shop/catalog";
import { PHOTOS } from "@/lib/photos";
import type { Locale } from "@/lib/site";
import { CardPrice } from "@/components/shop/CardPrice";
import { priced } from "@/lib/shop/pricing";
import { shopCopy } from "@/lib/shop/copy";

/** a picture of the piece on a wall: never the prayer corner, which holds a Quran and is no place for a price */
const wallPhoto = (p: Product) => p.images.find((i) => i.src !== PHOTOS.prayerCorner.src);

/** Two wood pieces sold by size, their photographs edge to edge. Nothing at all until there are two. */
export function WoodPair({ lang, products }: { lang: Locale; products: Product[] }) {
  const two = products.filter((p) => p.category === "bois" && !onQuote(p)).flatMap((p) => { const photo = wallPhoto(p); return photo ? [{ p, photo }] : []; }).slice(0, 2);
  if (two.length < 2) return null;
  return (
    <div className="wood-pair">
      {two.map(({ p, photo }) => (
        <Link key={p.slug} href={productUrl(lang, p.slug)} className="wood-piece">
          <Pic src={photo.src} alt={photo.alt[lang]} w={photo.w} h={photo.h} bg={photo.bg} sizes="(min-width:600px) 50vw, 100vw" />
          <span className="wood-piece-text"><b>{p.kind[lang]}</b><span><CardPrice p={priced(p)} lang={lang} from={shopCopy[lang].shop.from} /></span></span>
        </Link>
      ))}
    </div>
  );
}
