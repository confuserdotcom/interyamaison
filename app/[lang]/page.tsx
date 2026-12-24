import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Home } from "@/components/Home";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { type Locale, dicts, locales } from "@/lib/site";

type Props = { params: Promise<{ lang: string }> };

// the layout holds the home page's title; an unknown first word in the address gets the not-found page's
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) notFound();
  return {};
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) notFound();
  const l = lang as Locale;
  const t = dicts[l];

  return (
    <>
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Header lang={l} tone="over-photo" />
      <main id="main">
        <Home lang={l} />
      </main>
      <Footer lang={l} />
    </>
  );
}
