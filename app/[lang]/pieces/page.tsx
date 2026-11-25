import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RoomIndex } from "@/components/RoomPages";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { SmoothScroll } from "@/components/SmoothScroll";
import { roomPages } from "@/lib/roomPages";
import { seoMeta } from "@/lib/seo";
import { type Locale, dicts, locales } from "@/lib/site";

type Props = { params: Promise<{ lang: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => locales.map((lang) => ({ lang }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) return {};
  const c = roomPages[lang as Locale].index;
  return seoMeta({ lang: lang as Locale, path: "/pieces", title: `${c.title} — Interya`, description: c.description });
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) notFound();
  const l = lang as Locale;
  const t = dicts[l];
  return (
    <>
      <SmoothScroll />
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Header lang={l} path="/pieces" />
      <main id="main" className="content-page">
        <RoomIndex lang={l} />
      </main>
      <Footer lang={l} path="/pieces" />
    </>
  );
}
