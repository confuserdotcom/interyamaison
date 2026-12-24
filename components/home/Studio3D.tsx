import Link from "@/components/site/Link";
import { Pic } from "@/components/site/Pic";
import { Title } from "@/components/site/Title";
import type { Locale } from "@/lib/site";
import "./studio3d.css";

const T = {
  fr: {
    h2: "Voyez-le chez vous, en 3D.", p: "Choisissez une pièce, posez-la au mur, tournez autour. Le prix estimé suit chaque choix.", alt: "Le studio 3D : un miroir posé dans une pièce", nav: "Ouvrir le studio 3D avec",
    types: { mirror: "Un miroir", neon: "Un néon", art: "Un tableau", wallpaper: "Un papier peint", wood: "Un panneau bois" },
  },
  en: {
    h2: "See it at home, in 3D.", p: "Pick a piece, put it on the wall, walk around it. The estimated price follows every choice.", alt: "The 3D studio: a mirror placed in a room", nav: "Open the 3D studio with",
    types: { mirror: "A mirror", neon: "A neon", art: "A canvas", wallpaper: "A wallpaper", wood: "A wood panel" },
  },
};
const types = ["mirror", "neon", "art", "wallpaper", "wood"] as const;

/** The way into the 3D studio: a real capture of it, and one button per kind of piece. No 3D is loaded here. */
export function Studio3D({ lang }: { lang: Locale }) {
  const t = T[lang];
  return (
    <section className="s3d" id="studio-3d" aria-labelledby="s3d-h">
      <div className="wrap s3d-head"><Title id="s3d-h" lines={[t.h2]} align="center" /><p className="lede">{t.p}</p></div>
      <nav className="wrap s3d-types" aria-label={t.nav}>
        {types.map((k) => <Link key={k} className="s3d-type" href={`/${lang}/configurateur?type=${k}`} prefetch={false}>{t.types[k]}</Link>)}
      </nav>
      <Link className="s3d-view" href={`/${lang}/configurateur?type=mirror`} prefetch={false} tabIndex={-1} aria-hidden="true">
        <Pic src="/ambiance/studio-3d.webp" alt="" w={1920} h={1000} sizes="100vw" />
      </Link>
    </section>
  );
}
