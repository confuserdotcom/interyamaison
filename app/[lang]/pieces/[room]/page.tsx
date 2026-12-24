import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RoomBody } from "@/components/RoomPages";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { type RoomSlug, roomPages, roomSlugs } from "@/lib/roomPages";
import { roomSharePhoto, seoMeta } from "@/lib/seo";
import { pageSeo } from "@/lib/seoCopy";
import { type Locale, dicts, locales } from "@/lib/site";
import { breadcrumbLd, ldJson } from "@/lib/ld";

type Props = { params: Promise<{ lang: string; room: string }> };

// an unknown name reaches notFound() below, which answers in the page's language (CON-446)
export const dynamicParams = true;
export const generateStaticParams = () => locales.flatMap((lang) => roomSlugs.map((room) => ({ lang, room })));

const known = (lang: string, room: string) =>
  locales.includes(lang as Locale) && roomSlugs.includes(room as RoomSlug);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, room } = await params;
  if (!known(lang, room)) notFound();
  return seoMeta({
    lang: lang as Locale,
    path: `/pieces/${room}`,
    ...pageSeo[room as RoomSlug][lang as Locale],
    photo: roomSharePhoto(room as RoomSlug),
  });
}

export default async function Page({ params }: Props) {
  const { lang, room } = await params;
  if (!known(lang, room)) notFound();
  const l = lang as Locale;
  const t = dicts[l];
  const path = `/pieces/${room}`;
  return (
    <>
      {/* the room page's place in the site, for search results (CON-206) */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([
        { name: "Interya", path: `/${l}` },
        { name: roomPages[l].rooms[room as RoomSlug].title, path: `/${l}${path}` },
      ])) }} />
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Header lang={l} path={path} />
      <main id="main" className="content-page">
        <RoomBody slug={room as RoomSlug} lang={l} />
      </main>
      <Footer lang={l} />
    </>
  );
}
