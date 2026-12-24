import { Title } from "@/components/site/Title";
import { getBusiness } from "@/lib/businessFacts";
import type { Locale } from "@/lib/site";
import { Composer } from "./Composer";
import "./boiserie.css";

const T = {
  fr: { h2: "Votre mur, en bois.", p: "Une entrée avec son miroir, un mur TV avec son meuble. Touchez, le mur change." },
  en: { h2: "Your wall, in wood.", p: "An entrance with its mirror, a TV wall with its unit. Tap, and the wall changes." },
};

/** The woodwork section: its title, then the wall the visitor composes and asks a price for, on the spot. On the home page and on the Boiserie page. */
export async function WoodWall({ lang }: { lang: Locale }) {
  const b = await getBusiness();
  const t = T[lang];
  return (
    <section className="wood" id="entree" aria-labelledby="wood-h">
      <div className="wrap wood-head">
        <Title id="wood-h" lines={[t.h2]} align="center" />
        <p className="lede">{t.p}</p>
      </div>
      <Composer lang={lang} whatsapp={b.whatsapp ? `https://wa.me/${b.whatsapp}?text=` : null} />
    </section>
  );
}
