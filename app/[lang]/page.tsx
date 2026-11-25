import { notFound } from "next/navigation";
import { Home } from "@/components/Home";
import { Footer, Nav } from "@/components/Sections";
import { SmoothScroll } from "@/components/SmoothScroll";
import { type Locale, dicts, locales } from "@/lib/site";

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) notFound();
  const l = lang as Locale;
  const t = dicts[l];

  return (
    <>
      <SmoothScroll />
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Nav t={t} lang={l} tone="dark" />
      <main id="main">
        <Home lang={l} />
      </main>
      <Footer t={t} lang={l} />
    </>
  );
}
