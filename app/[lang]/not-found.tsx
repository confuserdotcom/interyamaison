import type { Metadata } from "next";
import { lang as rootLang } from "next/root-params";
import { NotFoundBody } from "@/components/NotFoundBody";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { pages } from "@/lib/pages";
import type { Locale } from "@/lib/site";

// a not-found page gets no params: the language comes from the address, French when it holds none
const language = async (): Promise<Locale> => ((await rootLang()) === "en" ? "en" : "fr");

// used when a page's own generateMetadata calls notFound(); one that returns {} leaves the home page's title
export async function generateMetadata(): Promise<Metadata> {
  return { title: `${pages[await language()].notFound.title} — Interya`, robots: { index: false } };
}

export default async function NotFound() {
  const l = await language();
  return (
    <>
      <Header lang={l} />
      <main id="main">
        <NotFoundBody lang={l} />
      </main>
      <Footer lang={l} />
    </>
  );
}
