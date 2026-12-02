import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Block, Head } from "@/components/ContentPages";
import { Btn } from "@/components/site/Btn";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { getGallery } from "@/lib/gallery/public";
import { captionFor, galleryCopy, galleryUrl } from "@/lib/gallery/words";
import { skipOptimizer } from "@/lib/imageSrc";
import { seoMeta } from "@/lib/seo";
import { type Locale, dicts, locales } from "@/lib/site";

type Props = { params: Promise<{ lang: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => locales.map((lang) => ({ lang }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) return {};
  const c = galleryCopy[lang as Locale];
  const items = await getGallery();
  // an empty page stays out of search engines until the first photo is up
  return seoMeta({ lang: lang as Locale, path: "/realisations", title: `${c.title} — Interya`, description: c.description, noindex: items.length === 0 });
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
        <Head h1={c.title} lede={c.lead} lang={l} />
        <Block>
          {items.length === 0 ? (
            <div className="work-empty" data-work-empty>
              <p>{c.empty}</p>
              <div className="work-actions">
                <Btn href={`/${l}/catalogue`}>{c.catalogue}</Btn>
                <Btn href={`/${l}/creer`} variant="secondary">{c.create}</Btn>
              </div>
            </div>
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
        </Block>
      </main>
      <Footer lang={l} />
    </>
  );
}
