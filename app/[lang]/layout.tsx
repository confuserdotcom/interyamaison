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
import { seoMeta } from "@/lib/seo";
import { type Locale, SITE_URL, dicts, locales } from "@/lib/site";
import { notFound } from "next/navigation";
import "../globals.css";
import "../galerie.css";


// no "dynamicParams = false" here: it would also hold for every page below, and a product or
// article added in the admin after the build would answer "not found". An unknown language is refused below.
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
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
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
        <SiteAnalytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
