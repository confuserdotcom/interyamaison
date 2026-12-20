import type { Metadata } from "next";
import { NotFoundBody } from "@/components/NotFoundBody";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { fontVars } from "@/lib/fonts";
import { pages } from "@/lib/pages";
import "./globals.css";
import "./galerie.css";

// an address that matches nothing has no language: French, the site's first
export const metadata: Metadata = { title: `${pages.fr.notFound.title} — Interya`, robots: { index: false } };

export default function GlobalNotFound() {
  return (
    // the script below adds "js" to <html> before React wakes: told so, as in app/[lang]/layout.tsx,
    // React does not report it as a mismatch on every page not found (CON-346)
    <html lang="fr" className={fontVars} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
      </head>
      <body>
        <Header lang="fr" />
        <main id="main">
          <NotFoundBody lang="fr" />
        </main>
        <Footer lang="fr" />
      </body>
    </html>
  );
}
