import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { fontVars } from "@/lib/fonts";
import { ArchDefs } from "@/components/brand/ArchDefs";
import { BusinessLd } from "@/components/BusinessLd";
import { MotionLoader } from "@/components/motion/MotionLoader";
import { PageFade } from "@/components/motion/PageFade";
import { PressThrough } from "@/components/motion/PressThrough";
import { Reveal } from "@/components/motion/Reveal";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { TrackClicks } from "@/components/TrackClicks";
import { EarlyPhoto } from "@/components/motion/EarlyPhoto";
import { NavPending } from "@/components/motion/NavPending";
import { covers } from "@/lib/shop/arrival";
import { seoMeta } from "@/lib/seo";
import { type Locale, SITE_URL, dicts, locales } from "@/lib/site";
import { notFound } from "next/navigation";
import { PIC_FALLBACK } from "@/lib/picFallback";
import "../globals.css";
import "../galerie.css";


// no "dynamicParams = false" here: it would also hold for every page below, and a product or
// article added in the admin after the build would answer "not found". An unknown language is refused below.
// a photo shows once it has loaded, with a short fade over its average colour, instead of painting
// in strips (CON-365). Set before the body is parsed, so no load event is missed; an error shows it too.
// On document, not window: an image's load event never reaches window. React can create an image off
// the page and a cached photo can load before it is inserted, so an image that arrives already loaded
// is marked on insertion.
const PIC_IN = "(function(){var d=document,m=function(t){t.setAttribute('data-in','')},f=function(e){if(e.target.tagName==='IMG')m(e.target)};d.documentElement.classList.add('js');d.addEventListener('load',f,true);d.addEventListener('error',f,true);new MutationObserver(function(r){for(var i=0;i<r.length;i++)for(var n=r[i].addedNodes,k=0;k<n.length;k++){var e=n[k];if(e.nodeType!==1)continue;var l=e.tagName==='IMG'?[e]:e.getElementsByTagName('img');for(var j=0;j<l.length;j++)if(l[j].complete)m(l[j])}}).observe(d.documentElement,{childList:true,subtree:true})})()";

export const generateStaticParams = () => locales.map((lang) => ({ lang }));

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  const l = (locales.includes(lang as Locale) ? lang : "fr") as Locale;
  const t = dicts[l];
  return {
    metadataBase: new URL(SITE_URL),
    ...seoMeta({ lang: l, path: "", title: t.meta.title, description: t.meta.description }),
  };
}

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) notFound();
  return (
    <html lang={lang} className={fontVars} suppressHydrationWarning>
      <head>
        {/* content only starts hidden (html.js) when scripts can reveal it */}
        <script dangerouslySetInnerHTML={{ __html: PIC_IN }} />
        {/* a photo the optimizer refuses (402 on Hobby past its monthly limit) asks for the original file once (CON-395) */}
        <script dangerouslySetInnerHTML={{ __html: PIC_FALLBACK }} />
        <BusinessLd lang={(locales.includes(lang as Locale) ? lang : "fr") as Locale} />
      </head>
      <body>
        <ArchDefs />
        <PageFade>{children}</PageFade>
        <MotionLoader />
        <PressThrough />
        <Reveal />
        <Analytics />
        <TrackClicks />
        <EarlyPhoto covers={covers()} />
        <NavPending />
        <SiteAnalytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
