import { Pic } from "@/components/site/Pic";
import { Title } from "@/components/site/Title";
import { type Work, wallWords } from "@/lib/boiserie";
import { PIECES } from "@/lib/looks";
import type { Locale } from "@/lib/site";
import { WallLink } from "./WallLink";
import "./looks.css";

const T = {
  fr: { h2: "Quelle pièce, chez vous ?", note: "Images d’ambiance. Touchez une pièce : elle s’ouvre sur le mur à composer, à vos mesures." },
  en: { h2: "Which piece, at your place?", note: "Ambiance pictures. Tap a piece: it opens on the wall to compose, at your size." },
};

/** Every piece of woodwork in a picture, each opening the composer on it. `works`: without those the owner hides. */
export function PieceLooks({ lang, works }: { lang: Locale; works: readonly Work[] }) {
  const t = T[lang], names = wallWords(lang).works;
  const list = PIECES.filter((p) => works.includes(p.work));
  if (!list.length) return null;
  return (
    <section className="looks" aria-labelledby="pieces-h">
      <div className="wrap looks-head"><Title id="pieces-h" lines={[t.h2]} align="center" /></div>
      <div className="looks-pieces">
        {list.map((p) => (
          <WallLink key={p.work} className="look-piece" pick={{ work: p.work }}>
            <Pic lighting={`wood-${p.work}`} src={p.src} alt="" w={1024} h={1024} sizes="(min-width:700px) 34vw, 50vw" />
            <b>{names[p.work]}</b>
          </WallLink>
        ))}
      </div>
      <p className="wrap looks-note looks-note--under">{t.note}</p>
    </section>
  );
}
