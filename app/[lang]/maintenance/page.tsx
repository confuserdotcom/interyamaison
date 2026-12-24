import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Wordmark } from "@/components/brand/Wordmark";
import { Btn } from "@/components/site/Btn";
import { mailto } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { pages } from "@/lib/pages";
import { type Locale, locales } from "@/lib/site";

type Props = { params: Promise<{ lang: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => locales.map((lang) => ({ lang }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) notFound();
  const m = pages[lang as Locale].maintenance;
  return { title: `${m.title} — Interya`, robots: { index: false } };
}

/** Shown on every address while MAINTENANCE_MODE=1. No navigation: it all leads here. */
export default async function Page({ params }: Props) {
  const b = await getBusiness();
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) notFound();
  const m = pages[lang as Locale].maintenance;
  return (
    <main id="main" className="maintenance">
      <div className="wrap not-found-inner">
        <Wordmark />
        <h1>{m.h1}</h1>
        <p className="lede">{m.sub}</p>
        <div className="actions">
          <Btn href={mailto(b, m.title)}>{m.write}</Btn>
          {b.phones.map((n) => (
            <Btn key={n} variant="secondary" href={`tel:${n.replace(/[^+\d]/g, "")}`}>{n}</Btn>
          ))}
        </div>
      </div>
    </main>
  );
}
