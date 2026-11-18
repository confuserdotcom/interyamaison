import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { fontVars } from "@/lib/fonts";
import { BusinessLd } from "@/components/BusinessLd";
import { type Locale, SITE_URL, dicts, locales } from "@/lib/site";
import "../globals.css";


export const dynamicParams = false;
export const generateStaticParams = () => locales.map((lang) => ({ lang }));

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  const t = dicts[(locales.includes(lang as Locale) ? lang : "fr") as Locale];
  return {
    metadataBase: new URL(SITE_URL),
    title: t.meta.title,
    description: t.meta.description,
    alternates: { languages: { fr: "/fr", en: "/en" } },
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
        <SpeedInsights />
      </body>
    </html>
  );
}
