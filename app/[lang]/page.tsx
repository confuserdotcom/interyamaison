import { notFound } from "next/navigation";
import { Configurator } from "@/components/Configurator";
import { Hero } from "@/components/Hero";
import { Journey } from "@/components/Journey";
import { RoomsRail } from "@/components/RoomsRail";
import { Book, Footer, Nav, Ways } from "@/components/Sections";
import { SmoothScroll } from "@/components/SmoothScroll";
import { Thread } from "@/components/Thread";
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
      <Nav t={t} lang={l} />
      <main id="main">
        <Hero lang={l} />
        <Journey lang={l} />
        <div className="threaded">
          <Thread group="page" start="top 70%" end="bottom bottom" />
          <Ways t={t} />
          <Configurator lang={l} />
          <RoomsRail rooms={t.rooms} />
          <Book t={t} />
        </div>
      </main>
      <Footer t={t} lang={l} />
    </>
  );
}
