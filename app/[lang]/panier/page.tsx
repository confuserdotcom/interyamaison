import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CartView } from "@/components/shop/CartView";
import { Shell, isLocale } from "@/components/shop/Shell";
import { shopCopy } from "@/lib/shop/copy";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  return { title: `${shopCopy[isLocale(lang) ? lang : "fr"].cart.title} — Interya`, robots: { index: false, follow: true } };
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <Shell lang={lang} path="/panier">
      <div className="wrap page-pad">
        <h1 className="caps">{shopCopy[lang].cart.title}</h1>
        <CartView lang={lang} />
      </div>
    </Shell>
  );
}
