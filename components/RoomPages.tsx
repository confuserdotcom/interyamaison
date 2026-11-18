import type { ReactNode } from "react";
import { blob, ellipse, line, rect } from "@/lib/sketch";
import { pages } from "@/lib/pages";
import { type RoomSlug, configLink, ideaSpec, roomPages, roomSlugs } from "@/lib/roomPages";
import type { Locale } from "@/lib/site";
import { mailto } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { Cta, Head } from "./ContentPages";
import { DrawOnView } from "./DrawOnView";
import { MirrorSketch } from "./MirrorSketch";
import { Rise } from "./Rise";
import { Sk } from "./Sk";
import { pageArt } from "./pageArt";
import { roomsArt } from "./roomsArt";
import { PhotoStrip } from "./PhotoStrip";
import { roomPhotos } from "@/lib/photos";
import { LIGHT_TONES } from "@/lib/lightsOn";
import { LightsOn } from "./LightsOn";
import { WallFill } from "./WallFill";

/** a standing wavy mirror beside a bedside table, in the 240 × 200 box */
const bedroom = (
  <>
    <Sk pts={blob(120, 100, 96, 84, 60, 5)} fill="var(--blush)" w={0} i={0} />
    <Sk pts={blob(92, 96, 34, 76, 40, 3)} closed seed={1} fill="var(--sky)" solid w={2.2} i={1} />
    <Sk pts={line([70, 160], [66, 178])} seed={2} w={2} i={2} />
    <Sk pts={line([114, 160], [118, 178])} seed={3} w={2} i={2} />
    <Sk pts={rect(170, 150, 50, 44, 6, 30)} closed seed={4} fill="var(--butter)" solid w={2} i={3} />
    <Sk pts={line([170, 128], [170, 104])} seed={5} w={1.6} double={false} i={4} />
    <Sk pts={ellipse(170, 96, 16, 11, 20)} closed seed={6} fill="var(--paper)" solid w={1.6} double={false} i={4} />
    <Sk pts={line([18, 180], [222, 180])} seed={7} w={1.6} c="var(--muted)" double={false} i={5} />
  </>
);

/** the drawing at the top of each room page, and its box */
const ART: Record<RoomSlug, [ReactNode, string]> = {
  "salle-de-bain": [roomsArt[1], "0 0 360 380"],
  entree: [roomsArt[0], "0 0 360 380"],
  salon: [roomsArt[2], "0 0 360 380"],
  chambre: [bedroom, "0 0 240 200"],
  bureau: [pageArt.forArt[3], "0 0 240 200"],
  "salon-de-coiffure": [pageArt.forArt[1], "0 0 240 200"],
  commerces: [pageArt.storefront, "0 0 240 200"],
};

export function RoomIndex({ lang }: { lang: Locale }) {
  const r = roomPages[lang];
  const names = r.rooms;
  return (
    <>
      <Head h1={r.index.h1} lede={r.index.lede} art={pageArt.shapes} />
      <section className="page-block">
        <div className="wrap">
          <ul className="room-index">
            {roomSlugs.map((slug, i) => (
              <li key={slug} className={`card tint-${i % 3}`}>
                <a href={`/${lang}/pieces/${slug}`}>
                  <DrawOnView className="page-card-art">
                    <svg viewBox={ART[slug][1]} aria-hidden="true">{ART[slug][0]}</svg>
                  </DrawOnView>
                  <h2>{names[slug].h1}</h2>
                  <p>{names[slug].lede}</p>
                  <span className="link-more">{r.index.open}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>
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
      <Head h1={c.h1} lede={c.lede} art={ART[slug][0]} viewBox={ART[slug][1]}>
        <div className="actions">
          <a className="btn" href={configLink(lang, slug)}>{r.ui.compose}</a>
          <a className="btn btn-line" href={mailto(b, `${r.ui.subject} : ${c.h1}`)}>{pages[lang].cta.write}</a>
        </div>
      </Head>

      <section className="page-block tone-cream">
        <div className="wrap">
          <Rise text={r.ui.tipsH} />
          <ol className="room-tips">
            {c.tips.map((tip, i) => (
              <li key={tip.t}>
                <span className="hand page-n">{i + 1}</span>
                <h3>{tip.t}</h3>
                <p>{tip.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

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

      <section className="page-block">
        <div className="wrap">
          <Rise text={r.ui.ideasH} />
          <p className="lede">{r.ui.ideasSub}</p>
          <ul className="room-ideas">
            {c.ideas.map((idea, i) => {
              const s = ideaSpec(slug, idea);
              return (
                <li key={idea.t} className={`card tint-${i % 3}`}>
                  <DrawOnView className="room-idea-art">
                    <MirrorSketch
                      shape={s.shape === "custom" ? "rect" : s.shape} frame={s.frame} glass={s.glass} led={s.led !== "none"} alive={false}
                      label={`${idea.t}. ${idea.d}`}
                    />
                    {s.qty > 1 && <span className="hand room-qty">× {s.qty}</span>}
                  </DrawOnView>
                  <h3>{idea.t}</h3>
                  <p>{idea.d}</p>
                  <a className="btn btn-line" href={configLink(lang, slug, idea)}>{r.ui.open3d}</a>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {photos.length > 0 && <PhotoStrip h2={r.ui.photosH} photos={photos} lang={lang} />}

      <section className="page-block tone-cream">
        <div className="wrap">
          <Rise text={r.ui.othersH} />
          <ul className="room-others">
            {roomSlugs.filter((x) => x !== slug).map((x) => (
              <li key={x}><a href={`/${lang}/pieces/${x}`}>{r.rooms[x].h1}</a></li>
            ))}
          </ul>
        </div>
      </section>

      <Cta p={pages[lang]} lang={lang} subject={`${r.ui.subject} : ${c.h1}`} />
    </>
  );
}
