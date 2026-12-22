import { Pic } from "@/components/site/Pic";
import { Title } from "@/components/site/Title";
import { Stars } from "@/components/shop/ui";
import type { OwnReviews } from "@/lib/publicReviews";
import { reviewPhotoUrl } from "@/lib/reviewPhoto";
import type { Review } from "@/lib/shop/data";
import type { Locale } from "@/lib/site";

const WORDS = {
  fr: { reply: "Réponse de l’atelier", photo: (who: string) => `La pièce chez ${who}, photo envoyée avec son avis`, verified: "Commande livrée" },
  en: { reply: "The workshop’s reply", photo: (who: string) => `The piece at ${who}’s home, a photo sent with the review`, verified: "Delivered order" },
} as const;

/**
 * The rating Google reads for this product: its own reviews only, never the atelier's as a whole
 * (that would be a false claim). `own` are the approved reviews of delivered orders holding it,
 * `shop` the ones the team entered for it. Null when there are none.
 */
export function productRating(own: OwnReviews, shop: Review[]) {
  const count = own.count + shop.length;
  if (!count) return null;
  const sum = (own.avg ?? 0) * own.count + shop.reduce((n, r) => n + r.rating, 0);
  return { "@type": "AggregateRating", ratingValue: (sum / count).toFixed(1), reviewCount: count };
}

/**
 * Reviews on a product page (CON-387): first those clients left after delivery of this very piece,
 * with their photo once the atelier approved it, then the team's for it. With neither, the shop's
 * latest few, as before. Nothing is shown when there is nothing real.
 */
export function ProductReviews({ lang, title, own, mine, others }: { lang: Locale; title: string; own: OwnReviews; mine: Review[]; others: Review[] }) {
  const w = WORDS[lang];
  const shop = own.items.length || mine.length ? mine : others.slice(0, 3);
  if (!own.items.length && !shop.length) return null;
  return (
    <section className="wrap product-more product-reviews" data-product-reviews={own.items.length}>
      <Title lines={[title]} />
      <div className="review-row">
        {own.items.map((r) => {
          const src = reviewPhotoUrl(r.photo?.path);
          return (
            <figure key={`own-${r.at}-${r.author}`} className="review" data-review-own>
              {src && r.photo && (
                <Pic className="review-photo" src={src} alt={w.photo(r.author)} w={r.photo.w} h={r.photo.h} sizes="(min-width:901px) 30vw, 100vw" />
              )}
              <blockquote lang={r.lang} dir={r.lang === "ar" ? "rtl" : undefined}>“{r.text}”</blockquote>
              {r.reply && <p className="review-reply"><span>{w.reply}</span> {r.reply}</p>}
              <figcaption>
                <bdi>{r.author}{r.city ? `, ${r.city}` : ""}</bdi> <Stars n={r.stars} label={`${r.stars} / 5`} />
                <span className="review-verified">{w.verified}</span>
              </figcaption>
            </figure>
          );
        })}
        {shop.map((r) => (
          <figure key={r.author + r.body.slice(0, 8)} className="review">
            <blockquote>“{r.body}”</blockquote>
            <figcaption>{r.author}{r.city ? `, ${r.city}` : ""} <Stars n={r.rating} label={`${r.rating} / 5`} /></figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
