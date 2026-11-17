import { NotFoundBody } from "@/components/ContentPages";
import { Footer, Nav } from "@/components/Sections";
import { dicts } from "@/lib/site";

// a 404 has no language in hand: French, the site's first language
export default function NotFound() {
  const t = dicts.fr;
  return (
    <>
      <Nav t={t} lang="fr" />
      <main id="main">
        <NotFoundBody lang="fr" />
      </main>
      <Footer t={t} lang="fr" />
    </>
  );
}
