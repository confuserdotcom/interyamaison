"use client";
import { useT } from "@/app/admin/Providers";
import Link from "next/link";
import { RecordFact } from "@/components/admin/ui";

export type OrderReview = { stars: number; text: string | null; status: string; reply: string | null };

/** after delivery, in the order's facts: the client's review, or that none came yet. Asking for one is in "Envoyer ▾" */
export function ReviewFact({ review, asked }: { review: OrderReview | null; /** someone already asked by hand */ asked: boolean }) {
  const t = useT();
  return (
    <RecordFact label={t("Avis du client")}>
      <div data-order-review={review ? review.stars : "none"}>
        {review ? (
          <>
            <p className="stars-ink" role="img" aria-label={t("{stars} sur 5", { stars: review.stars })}>{"★".repeat(review.stars)}<span className="stars-off">{"★".repeat(5 - review.stars)}</span></p>
            {review.text && <blockquote className="review-text">{review.text}</blockquote>}
            <Link className="link" href={review.status === "new" ? "/admin/reviews" : `/admin/reviews?tab=${review.status}`}>{t("Voir")}</Link>
          </>
        ) : <span className="muted">{asked ? t("Avis déjà demandé. Pas encore de réponse.") : t("Pas encore d'avis. Le client peut l'écrire sur sa page de suivi.")}</span>}
      </div>
    </RecordFact>
  );
}
