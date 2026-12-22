import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { CatOpening } from "@/components/shop/CatOpening";
import { Shell, isLocale } from "@/components/shop/Shell";

/**
 * What the catalogue and its categories share: the shop's frame and the film (CON-425). It lives in
 * a layout because Next keeps a layout mounted while the page inside it changes: the same <video>
 * goes on playing from one category to the next. Drawn by each page, it would start again each time.
 */
export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <Shell lang={lang} path="/catalogue">
      <div className="cat-page">
        <CatOpening />
        {children}
      </div>
    </Shell>
  );
}
