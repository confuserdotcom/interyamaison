import Link from "@/components/site/Link";
import { Btn } from "@/components/site/Btn";
import { Pic } from "@/components/site/Pic";
import { mailto } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { pages } from "@/lib/pages";
import { LIGHT_TONES } from "@/lib/lightsOn";
import { roomPhotos } from "@/lib/photos";
import { type RoomSlug, configLink, roomPages, roomSlugs } from "@/lib/roomPages";
import type { Locale } from "@/lib/site";
import { Block, Cta, Head, Strip } from "./ContentPages";
import { LightsOn } from "./LightsOn";
import { WallFill } from "./WallFill";

export function RoomIndex({ lang }: { lang: Locale }) {
  const r = roomPages[lang];
  const names = r.rooms;
  return (
    <>
      <Head h1={r.index.h1} lede={r.index.lede} lang={lang} />
      <Block>
        <ul className="room-index">
          {roomSlugs.map((slug) => {
            const ph = roomPhotos[slug][0];
            return (
              <li key={slug}>
                <Link href={`/${lang}/pieces/${slug}`} data-cursor="view">
                  {ph && <Pic src={ph.src} alt={ph.alt[lang]} w={ph.w} h={ph.h} sizes="(min-width:1025px) 30vw, (min-width:601px) 50vw, 100vw" />}
                  <h2>{names[slug].h1}</h2>
                  <p>{names[slug].lede}</p>
                  <span className="link-more">{r.index.open}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Block>
      <Cta p={pages[lang]} lang={lang} />
    </>
  );
}

export async function RoomBody({ slug, lang }: { slug: RoomSlug; lang: Locale }) {
  const b = await getBusiness();
  const r = roomPages[lang];
  const c = r.rooms[slug];
  const photos = roomPhotos[slug];
  return (
    <>
      <Head h1={c.h1} lede={c.lede} photo={photos[0]} lang={lang}>
        <div className="actions">
          <Btn plain href={configLink(lang, slug)}>{r.ui.compose}</Btn>
          <Btn variant="secondary" href={mailto(b, `${r.ui.subject} : ${c.h1}`)}>{pages[lang].cta.write}</Btn>
        </div>
      </Head>

      <Block h2={r.ui.tipsH} tint>
        <ol className="pg-cards">
          {c.tips.map((tip, i) => (
            <li key={tip.t}>
              <span className="tag">{`0${i + 1}`}</span>
              <h3>{tip.t}</h3>
              <p>{tip.d}</p>
            </li>
          ))}
        </ol>
      </Block>

      {slug === "salle-de-bain" && (
        <LightsOn
          h2={r.ui.lightsH} sub={r.ui.lightsSub} tones={r.ui.lightsTones.split("|")} cta={r.ui.lightsCta} label={r.ui.lightsAlt}
          hrefs={LIGHT_TONES.map((tone) => configLink(lang, slug, { t: "", d: "", spec: { led: "back", tone } }))}
        />
      )}

      {slug === "salon" && (
        <WallFill
          h2={r.ui.wallH} sub={r.ui.wallSub} cta={r.ui.wallCta} label={r.ui.wallAlt} sofa={r.ui.wallSofa} height={r.ui.wallHeight}
          href={configLink(lang, slug, c.ideas[0])}
        />
      )}

      <Block h2={r.ui.ideasH}>
        <p className="lede">{r.ui.ideasSub}</p>
        <ul className="pg-cards room-ideas">
          {c.ideas.map((idea) => (
            <li key={idea.t}>
              <h3>{idea.t}</h3>
              <p>{idea.d}</p>
              <Btn variant="secondary" plain href={configLink(lang, slug, idea)}>{r.ui.open3d}</Btn>
            </li>
          ))}
        </ul>
      </Block>

      {photos.length > 1 && <Strip photos={photos.slice(1)} lang={lang} />}

      <Block h2={r.ui.othersH} tint>
        <ul className="room-others">
          {roomSlugs.filter((x) => x !== slug).map((x) => (
            <li key={x}><Link href={`/${lang}/pieces/${x}`}>{r.rooms[x].h1}</Link></li>
          ))}
        </ul>
      </Block>

      <Cta p={pages[lang]} lang={lang} subject={`${r.ui.subject} : ${c.h1}`} />
    </>
  );
}
