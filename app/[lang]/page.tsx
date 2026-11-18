import { notFound } from "next/navigation";
import { Configurator } from "@/components/Configurator";
import { Hero } from "@/components/Hero";
import { CncTeaser, FaqPreview, ProsStrip, Reviews, WorkStrip } from "@/components/HomeSections";
import { LogoAssembly } from "@/components/LogoAssembly";
import { Journey } from "@/components/Journey";
import { Process } from "@/components/Process";
import { RoomsRail } from "@/components/RoomsRail";
import { Book, Footer, Nav, Ways } from "@/components/Sections";
import { SmoothScroll } from "@/components/SmoothScroll";
import { Thread } from "@/components/Thread";
import { pages } from "@/lib/pages";
import { type Locale, dicts, locales } from "@/lib/site";

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) notFound();
  const l = lang as Locale;
  const t = dicts[l];
  const p = pages[l];

  return (
    <>
      <SmoothScroll />
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Nav t={t} lang={l} />
      <main id="main">
        <Hero lang={l} />
        <LogoAssembly h2={p.home.assembleH} sub={p.home.assembleSub} label={p.home.assembleAlt} />
        <Journey lang={l} />
        <div className="threaded">
          <Thread group="page" start="top 70%" end="bottom bottom" />
          <Ways t={t} />
          <Configurator lang={l} />
          <Process h2={p.process.h2} sub={p.process.sub} steps={p.process.steps} thread="page" />
          <CncTeaser p={p} lang={l} />
          <WorkStrip p={p} lang={l} />
          <Reviews p={p} lang={l} />
          <RoomsRail rooms={t.rooms} />
          <Book t={t} />
        </div>
        <ProsStrip p={p} lang={l} />
        <FaqPreview p={p} lang={l} />
      </main>
      <Footer t={t} lang={l} />
    </>
  );
}
