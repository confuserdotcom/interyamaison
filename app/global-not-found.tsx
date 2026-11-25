import type { Metadata } from "next";
import { NotFoundBody } from "@/components/ContentPages";
import { Footer, Nav } from "@/components/Sections";
import { fontVars } from "@/lib/fonts";
import { pages } from "@/lib/pages";
import { dicts } from "@/lib/site";
import "./globals.css";
import "./galerie.css";

// an address that matches nothing has no language: French, the site's first
export const metadata: Metadata = { title: `${pages.fr.notFound.title} — Interya`, robots: { index: false } };

export default function GlobalNotFound() {
  const t = dicts.fr;
  return (
    <html lang="fr" className={fontVars}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
      </head>
      <body>
        <Nav t={t} lang="fr" />
        <main id="main">
          <NotFoundBody lang="fr" />
        </main>
        <Footer t={t} lang="fr" />
      </body>
    </html>
  );
}
