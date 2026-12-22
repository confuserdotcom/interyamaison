import Link from "@/components/site/Link";
import type { CSSProperties } from "react";
import { Pic } from "@/components/site/Pic";
import { arriveAttr } from "@/lib/arrivalPhoto";
import { productPhoto } from "@/lib/shop/arrival";
import { type Product, productUrl } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { priced } from "@/lib/shop/pricing";
import type { Locale } from "@/lib/site";
import { CardPrice } from "./CardPrice";
import { FavHeart } from "./FavHeart";

/**
 * The product card of the catalogue and the home page: 4:5 photo that wipes in, the room shot on hover, finish dots, name, type and price.
 * The heart (CON-389) sits over the photo but beside the link, in the same cell: a button inside a link would be two controls in one.
 */
export function ProductCard({ p, lang, priority = false, index = 0 }: { p: Product; lang: Locale; priority?: boolean; index?: number }) {
  const t = shopCopy[lang];
  const a = p.images[0];
  // on hover: the piece at home when the shot system made one, else the next photograph
  const b = p.images.find((im) => im.shot === "room") ?? p.images[1];
  const dots = (p.finishes ?? []).slice(0, 5);
  const sizes = "(min-width:1025px) 30vw, 50vw";
  return (
    <div className="pcard-cell">
      <Link className="pcard" href={productUrl(lang, p.slug)} data-cursor="view" data-arrive={arriveAttr(productPhoto(p))} style={{ "--i": index % 4 } as CSSProperties}>
        <span className="pcard-img" data-ripple data-reveal="clip">
          {/* no picture flies to the product page: shop pages cross-fade like every other page */}
          <Pic src={a.src} alt={a.alt[lang]} w={a.w} h={a.h} sizes={sizes} priority={priority} bg={a.bg} />
          {b && <Pic className="pcard-b" src={b.src} alt="" w={b.w} h={b.h} sizes={sizes} bg={b.bg} />}
          {p.madeToOrder && <span className="pcard-tag">{lang === "fr" ? "Sur commande" : "Made to order"}</span>}
        </span>
        <span className="pcard-row">
          <h3 className="pcard-name">{p.name}</h3>
          {dots.length > 1 && (
            <span className="pcard-dots" aria-label={dots.map((d) => d.label[lang]).join(", ")} role="img">
              {dots.map((d) => <i key={d.id} style={{ background: d.swatch }} />)}
            </span>
          )}
        </span>
        <span className="pcard-meta">{p.kind[lang]} · <CardPrice p={priced(p)} lang={lang} from={t.shop.from} /></span>
      </Link>
      <FavHeart slug={p.slug} name={p.name} lang={lang} />
    </div>
  );
}
