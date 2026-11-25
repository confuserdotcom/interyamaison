import { Title } from "@/components/site/Title";
import type { Review } from "@/lib/shop/data";
import { shopCopy } from "@/lib/shop/copy";
import type { Locale } from "@/lib/site";

/** Three reviews; marked as examples until real ones are entered. Leads into the footer line. */
export function Reviews({ lang, reviews, sample }: { lang: Locale; reviews: Review[]; sample: boolean }) {
  const c = shopCopy[lang].home.reviews;
  return (
    <section className="home-reviews" aria-labelledby="reviews-h">
      <div className="wrap home-head">
        <Title id="reviews-h" eyebrow={c.eyebrow} lines={[c.h2]} />
        {sample && <span className="tag">{c.sample}</span>}
      </div>
      <div className="wrap home-reviews-grid">
        {reviews.slice(0, 3).map((r) => (
          <figure key={r.author + r.body.slice(0, 12)} className="home-quote">
            <blockquote>{r.body}</blockquote>
            <figcaption>
              <span>{r.author}</span>
              {r.city && <span>{r.city}</span>}
              <span aria-label={`${r.rating} / 5`}>{r.rating} / 5</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
