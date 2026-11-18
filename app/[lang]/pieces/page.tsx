import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RoomIndex } from "@/components/RoomPages";
import { Footer, Nav } from "@/components/Sections";
import { SmoothScroll } from "@/components/SmoothScroll";
import { roomPages } from "@/lib/roomPages";
import { type Locale, dicts, locales } from "@/lib/site";

type Props = { params: Promise<{ lang: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => locales.map((lang) => ({ lang }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) return {};
  const c = roomPages[lang as Locale].index;
  return {
    title: `${c.title} — Interya Maison`,
    description: c.description,
    alternates: { languages: Object.fromEntries(locales.map((l) => [l, `/${l}/pieces`])) },
  };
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
      <Nav t={t} lang={l} path="/pieces" />
      <main id="main" className="content-page">
        <RoomIndex lang={l} />
      </main>
      <Footer t={t} lang={l} path="/pieces" />
    </>
  );
}
