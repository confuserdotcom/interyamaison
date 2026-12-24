import { Title } from "@/components/site/Title";
import { getBusiness } from "@/lib/businessFacts";
import { getShopSettings } from "@/lib/shop/data";
import { wallOff } from "@/lib/shop/options";
import type { Locale } from "@/lib/site";
import { Composer } from "./Composer";
import "./boiserie.css";

const T = {
  fr: { h2: "Votre mur, en bois.", p: "Du mur TV au dressing : choisissez la matière, les rangements, l’ouverture. Touchez une porte, elle s’ouvre." },
  en: { h2: "Your wall, in wood.", p: "From TV wall to wardrobe: choose the material, the storage, the handles. Tap a door, and it opens." },
};

/** The woodwork section: its title, then the wall the visitor composes and asks a price for, on the spot. On the home page and on the Boiserie page. */
export async function WoodWall({ lang }: { lang: Locale }) {
  const [b, s] = await Promise.all([getBusiness(), getShopSettings()]);
  const t = T[lang];
  return (
    <section className="wood" id="entree" aria-labelledby="wood-h">
      <div className="wrap wood-head">
        <Title id="wood-h" lines={[t.h2]} align="center" />
        <p className="lede">{t.p}</p>
      </div>
      <Composer lang={lang} whatsapp={b.whatsapp ? `https://wa.me/${b.whatsapp}?text=` : null} off={wallOff(s.off)} />
    </section>
  );
}
