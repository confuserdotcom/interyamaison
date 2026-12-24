import { Title } from "@/components/site/Title";
import { Btn } from "@/components/site/Btn";
import { shopCopy } from "@/lib/shop/copy";
import type { Locale } from "@/lib/site";
import { WallStage } from "./WallStage";

/**
 * "Appuyez sur l'interrupteur": a mirror on a plaster wall, at its real size with its measurements,
 * and a wall switch the visitor really presses (WallStage.tsx). The wall is drawn to scale:
 * 320 × 250 cm, a Ø 80 cm mirror centred 150 cm above the floor, the switch at 110 cm.
 */
export function WallStory({ lang }: { lang: Locale }) {
  const c = shopCopy[lang].home.wall;
  return (
    <section className="home-wall" aria-labelledby="wall-h">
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

        <WallStage words={{ label: c.label, width: c.width, height: c.height, lightSwitch: c.lightSwitch }} />
      </div>
    </section>
  );
}
