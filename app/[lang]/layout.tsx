import type { Metadata } from "next";
import { Cormorant_Garamond, Manrope, Shantell_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { type Locale, dicts, locales } from "@/lib/site";
import "../globals.css";

const display = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], variable: "--font-display" });
const text = Manrope({ subsets: ["latin"], variable: "--font-text" });
const hand = Shantell_Sans({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-hand" });

export const dynamicParams = false;
export const generateStaticParams = () => locales.map((lang) => ({ lang }));

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  const t = dicts[(locales.includes(lang as Locale) ? lang : "fr") as Locale];
  return {
    title: t.meta.title,
    description: t.meta.description,
    alternates: { languages: { fr: "/fr", en: "/en" } },
  };
}

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return (
    <html lang={lang} className={`${display.variable} ${text.variable} ${hand.variable}`} suppressHydrationWarning>
      <head>
        {/* sketches only start hidden when scripts can draw them */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
