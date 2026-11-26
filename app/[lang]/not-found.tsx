import { NotFoundBody } from "@/components/NotFoundBody";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";

// a 404 has no language in hand: French, the site's first language
export default function NotFound() {
  return (
    <>
      <Header lang="fr" />
      <main id="main">
        <NotFoundBody lang="fr" />
      </main>
      <Footer lang="fr" />
    </>
  );
}
