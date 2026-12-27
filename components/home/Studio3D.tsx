import Image from "next/image";
import { Title } from "@/components/site/Title";
import type { Locale } from "@/lib/site";
import { KindIcon } from "@/components/studio/icons";
import type { Kind } from "@/components/studio/studioCopy";
import { StudioDoor } from "./StudioDoor";
import "./studio3d.css";

const T = {
  fr: {
    h2: "Voyez-le chez vous, en 3D.", p: "Entrez dans la pièce, posez votre miroir, tournez autour. Le prix estimé suit chaque choix.", nav: "Ouvrir le studio 3D avec",
    types: [["mirror", "Un miroir"], ["neon", "Un néon"], ["art", "Un tableau"], ["wallpaper", "Un papier peint"], ["wood", "Un panneau bois"]],
  },
  en: {
    h2: "See it at home, in 3D.", p: "Step into the room, hang your mirror, walk around it. The estimated price follows every choice.", nav: "Open the 3D studio with",
    types: [["mirror", "A mirror"], ["neon", "A neon"], ["art", "A canvas"], ["wallpaper", "A wallpaper"], ["wood", "A wood panel"]],
  },
} satisfies Record<Locale, { h2: string; p: string; nav: string; types: [Kind, string][] }>;

/** The way into the 3D studio: a film of it, entered without leaving the page (StudioDoor.tsx), and one button per kind of piece, with the picture the studio gives it (drawn here, on the server). */
export function Studio3D({ lang }: { lang: Locale }) {
  const t = T[lang];
  return (
    <section className="s3d" id="studio-3d" aria-labelledby="s3d-h">
      <div className="wrap s3d-head"><Title id="s3d-h" lines={[t.h2]} align="center" /><p className="lede">{t.p}</p></div>
      <StudioDoor lang={lang} types={t.types.map(([k, name]) => [k, name, <KindIcon key={k} kind={k} />])} nav={t.nav} picture={
        <picture>
          {/* A still looking straight at the mirror, from the same room at 12.04 seconds. */}
          <source media="(prefers-reduced-motion: reduce) and (orientation: portrait)" srcSet="/studio/room-tall.webp" />
          <source media="(prefers-reduced-motion: reduce)" srcSet="/studio/room-wide.webp" />
          <source media="(orientation: portrait)" srcSet="/ambiance/studio-drone-tall.webp" />
          <Image src="/ambiance/studio-drone.webp" alt="" width={1440} height={900} unoptimized />
        </picture>
      } />
    </section>
  );
}
