import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { fontVars } from "@/lib/fonts";
import { BusinessLd } from "@/components/BusinessLd";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { TrackClicks } from "@/components/TrackClicks";
import { seoMeta } from "@/lib/seo";
import { type Locale, SITE_URL, dicts, locales } from "@/lib/site";
import "../globals.css";


export const dynamicParams = false;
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
  return (
    <html lang={lang} className={fontVars} suppressHydrationWarning>
      <head>
        {/* sketches only start hidden when scripts can draw them */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
        <BusinessLd lang={(locales.includes(lang as Locale) ? lang : "fr") as Locale} />
      </head>
      <body>
        {children}
        <Analytics />
        <TrackClicks />
        <SiteAnalytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
