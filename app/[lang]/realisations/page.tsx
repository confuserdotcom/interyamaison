import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Block, Head } from "@/components/ContentPages";
import { Btn } from "@/components/site/Btn";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { Pic } from "@/components/site/Pic";
import { getGallery } from "@/lib/gallery/public";
import { captionFor, galleryCopy, galleryUrl } from "@/lib/gallery/words";
import { skipOptimizer } from "@/lib/imageSrc";
import { REAL_WORK } from "@/lib/photos";
import { seoMeta } from "@/lib/seo";
import { pageSeo } from "@/lib/seoCopy";
import { type Locale, dicts, locales } from "@/lib/site";

type Props = { params: Promise<{ lang: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => locales.map((lang) => ({ lang }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) notFound();
  const items = await getGallery();
  // an empty page stays out of search engines until the first photo is up
  return seoMeta({ lang: lang as Locale, path: "/realisations", ...pageSeo.realisations[lang as Locale], noindex: items.length === 0 });
}

/** "Our work": photos of delivered pieces, each one shown with the client's agreement */
export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) notFound();
  const l = lang as Locale;
  const t = dicts[l];
  const c = galleryCopy[l];
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const items = (await getGallery()).flatMap((g) => {
    const src = base ? galleryUrl(base, g.path) : null;
    return src ? [{ ...g, src, text: captionFor(g, l) }] : [];
  });
  return (
    <>
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Header lang={l} path="/realisations" />
      <main id="main" className="content-page">
        <Head h1={c.title} lede={items.length ? c.lead : c.own} lang={l} />
        <Block>
          {items.length === 0 ? (
            // until the team publishes its first photos: the atelier's own, all real pieces (lib/photos.ts)
            <ul className="work-grid" data-work-empty>
              {REAL_WORK.map((ph, i) => (
                <li key={ph.src}><Pic src={ph.src} alt={ph.alt[l]} w={ph.w} h={ph.h} sizes="(min-width:901px) 33vw, (min-width:600px) 50vw, 100vw" priority={i < 2} /></li>
              ))}
            </ul>
          ) : (
            <ul className="work-grid" data-work={items.length}>
              {items.map((g, i) => (
                <li key={g.path}>
                  <figure>
                    <Image src={g.src} alt={g.text ?? c.alt} width={g.width} height={g.height} unoptimized={skipOptimizer(g.src)}
                      sizes="(min-width:901px) 33vw, (min-width:600px) 50vw, 100vw" priority={i < 2} />
                    {g.text && <figcaption>{g.text}</figcaption>}
                  </figure>
                </li>
              ))}
            </ul>
          )}
          <div className="actions work-actions">
            <Btn href={`/${l}/catalogue`}>{c.catalogue}</Btn>
            <Btn href={`/${l}/creer`} variant="secondary">{c.create}</Btn>
          </div>
        </Block>
      </main>
      <Footer lang={l} />
    </>
  );
}
