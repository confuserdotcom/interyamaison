import { notFound } from "next/navigation";
import { Home } from "@/components/Home";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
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
      <Header lang={l} />
      <main id="main">
        <Home lang={l} />
      </main>
      <Footer lang={l} />
    </>
  );
}
