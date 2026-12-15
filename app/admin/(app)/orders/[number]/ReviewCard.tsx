"use client";
import { useT } from "@/app/admin/Providers";
import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Alert } from "../../../Alert";
import { logOrderReply } from "../actions";

export type OrderReview = { stars: number; text: string | null; status: string; reply: string | null };

/** after delivery: the client's review, or a ready WhatsApp message asking for one */
export function ReviewCard({ id, review, ask, asked }: {
  id: string; review: OrderReview | null;
  /** the wa.me link with the message, when the client has a phone and a page */
  ask: string | null;
  /** someone already asked by hand */
  asked: boolean;
}) {
  const t = useT();
  const [error, setError] = useState<string>();
  const [, run] = useTransition();
  return (
    <section className="card stack" aria-labelledby="h-review" data-order-review={review ? review.stars : "none"}>
      <div className="card-head">
        <h2 id="h-review">{t("Avis du client")}</h2>
        {review && <Link className="link" href={review.status === "new" ? "/admin/reviews" : `/admin/reviews?tab=${review.status}`}>{t("Voir")}</Link>}
      </div>
      {review ? (
        <>
          <p className="stars-ink" aria-label={t("{stars} sur 5", { stars: review.stars })}>{"★".repeat(review.stars)}<span className="stars-off">{"★".repeat(5 - review.stars)}</span></p>
          {review.text && <blockquote className="review-text">{review.text}</blockquote>}
        </>
      ) : (
        <>
          <p className="meta">{asked ? t("Avis déjà demandé. Pas encore de réponse.") : t("Pas encore d'avis. Le client peut l'écrire sur sa page de suivi.")}</p>
          {ask && (
            <div>
              <a className="btn btn-wa" href={ask} target="_blank" rel="noopener" data-review-ask
                onClick={() => run(async () => setError((await logOrderReply(id, "whatsapp", "Avis demandé sur WhatsApp")).error))}>
                <MessageCircle aria-hidden="true" strokeWidth={1.75} />{t("Demander un avis")}
              </a>
            </div>
          )}
          {error && <Alert kind="bad">{error}</Alert>}
        </>
      )}
    </section>
  );
}
