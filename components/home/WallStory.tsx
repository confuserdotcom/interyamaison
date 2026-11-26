import { Title } from "@/components/site/Title";
import { Btn } from "@/components/site/Btn";
import { shopCopy } from "@/lib/shop/copy";
import type { Locale } from "@/lib/site";

/**
 * "Du mur à la pièce": an empty plaster wall, the piece at its real size with its
 * measurements, then the room dims and the LED comes on. The wall is drawn to scale:
 * 320 × 250 cm, a Ø 80 cm mirror centred 150 cm above the floor.
 * Without the desktop layer (phones, reduced motion) it shows the lit, finished state;
 * on phones the light switches on when the stage is revealed (.is-in).
 */
export function WallStory({ lang }: { lang: Locale }) {
  const c = shopCopy[lang].home.wall;
  return (
    <section className="home-wall" data-scene="wall" aria-labelledby="wall-h">
      <div className="scene-pin">
        <div className="wrap grid home-wall-in">
          <div className="home-wall-copy">
            <Title id="wall-h" eyebrow={c.eyebrow} lines={[c.h2]} />
            <ol className="wall-steps">
              {c.steps.map(([t, d], i) => (
                <li key={t}>
                  <span className="wall-n" aria-hidden="true">{i + 1}</span>
                  <span className="wall-t">{t}</span>
                  <span className="wall-d">{d}</span>
                </li>
              ))}
            </ol>
            <Btn href={`/${lang}/creer`} variant="primary" magnetic>{c.cta}</Btn>
          </div>

          <div className="wall-stage" role="img" aria-label={c.label} data-reveal>
            <svg className="wall-lines" data-step="2" viewBox="0 0 320 250" aria-hidden="true">
              {/* width, above the mirror */}
              <line x1="120" y1="38" x2="200" y2="38" />
              <line x1="120" y1="33" x2="120" y2="43" />
              <line x1="200" y1="33" x2="200" y2="43" />
              {/* height of the centre above the floor */}
              <line x1="232" y1="90" x2="232" y2="240" />
              <line x1="227" y1="90" x2="237" y2="90" />
              <line x1="227" y1="240" x2="237" y2="240" />
              <line x1="204" y1="90" x2="224" y2="90" />
            </svg>
            <div className="wall-piece" data-step="1">
              <span className="wall-mirror" />
              <span className="wall-label wall-label-w">{c.width}</span>
              <span className="wall-label wall-label-h">{c.height}</span>
            </div>
            <div className="wall-dim" />
            <div className="piece-glow" />
          </div>
        </div>
      </div>
    </section>
  );
}
