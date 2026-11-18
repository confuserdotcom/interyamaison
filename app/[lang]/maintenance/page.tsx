import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DrawOnView } from "@/components/DrawOnView";
import { pageArt } from "@/components/pageArt";
import { mailto } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { pages } from "@/lib/pages";
import { type Locale, locales } from "@/lib/site";

type Props = { params: Promise<{ lang: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => locales.map((lang) => ({ lang }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  const m = pages[(locales.includes(lang as Locale) ? lang : "fr") as Locale].maintenance;
  return { title: `${m.title} — Interya`, robots: { index: false } };
}

/** Shown on every address while MAINTENANCE_MODE=1. No navigation: it all leads here. */
export default async function Page({ params }: Props) {
  const b = await getBusiness();
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) notFound();
  const m = pages[lang as Locale].maintenance;
  return (
    <main id="main" className="page-head not-found maintenance">
      <div className="wrap not-found-inner">
        <p className="brand">Interya</p>
        <DrawOnView className="not-found-art">
          <svg viewBox="0 0 240 200" aria-hidden="true">{pageArt.bench}</svg>
        </DrawOnView>
        <h1>{m.h1}</h1>
        <p className="lede">{m.sub}</p>
        <div className="actions">
          <a className="btn btn-big" href={mailto(b, m.title)}>{m.write}</a>
          {b.phones.map((n) => (
            <a key={n} className="btn btn-big btn-line" href={`tel:${n.replace(/[^+\d]/g, "")}`}>{n}</a>
          ))}
        </div>
      </div>
    </main>
  );
}
