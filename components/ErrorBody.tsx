"use client";
import { useEffect } from "react";
import { Btn } from "@/components/site/Btn";
import { report } from "@/lib/observability/report";
import type { Locale } from "@/lib/site";

const copy = {
  fr: {
    h1: "Cette page n’a pas pu s’afficher.",
    sub: "Le problème vient de chez nous, pas de vous. Nous en sommes prévenus. Réessayez, ou revenez à l’accueil.",
    retry: "Réessayer",
    home: "Retour à l’accueil",
  },
  en: {
    h1: "This page could not be shown.",
    sub: "The problem is on our side, not yours, and we have been told. Try again, or go back to the home page.",
    retry: "Try again",
    home: "Back to the home page",
  },
} satisfies Record<Locale, Record<string, string>>;

/** What a visitor sees when a page breaks: what happened, that it is not their fault, two ways on (CON-105). */
export function ErrorBody({ lang, error, retry }: { lang: Locale; error: unknown; retry: () => void }) {
  const t = copy[lang];
  useEffect(() => report(error), [error]);
  return (
    <main id="main">
      <section className="pg-head wrap not-found" data-error-page>
        <div className="not-found-inner">
          <h1>{t.h1}</h1>
          <p className="lede">{t.sub}</p>
          <div className="error-actions">
            <Btn type="button" variant="primary" onClick={() => retry()}>{t.retry}</Btn>
            <Btn href={`/${lang}`} variant="secondary" plain>{t.home}</Btn>
          </div>
        </div>
      </section>
    </main>
  );
}
