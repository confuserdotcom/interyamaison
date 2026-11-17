"use client";

import { useState } from "react";
import { blob } from "@/lib/sketch";
import { DEFAULT_SPEC, normalize, toQuery } from "@/lib/mirror";
import { CONTACT_EMAIL, type FrameId, type GlassId, type Locale, type ShapeId, dicts, frameIds, glassIds, shapeIds } from "@/lib/site";
import { DrawOnView } from "./DrawOnView";
import { MirrorSketch } from "./MirrorSketch";
import { Sk } from "./Sk";

const SWATCH: Record<string, string> = {
  brass: "var(--brass)", oak: "#C9A77C", walnut: "#7A5238", black: "var(--ink)",
  clear: "var(--sky)", bronze: "#E6CBAA", smoked: "#BDB7B2",
};

export function Configurator({ lang }: { lang: Locale }) {
  const t = dicts[lang].config;
  const [shape, setShape] = useState<ShapeId>("arch");
  const [frame, setFrame] = useState<FrameId>("brass");
  const [glass, setGlass] = useState<GlassId>("clear");
  const [led, setLed] = useState(false);
  const [fog, setFog] = useState(false);

  const summary = t.summary(t.shapes[shape], t.frames[frame], t.glasses[glass], led, fog);
  const mail = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t.subject)}&body=${encodeURIComponent(summary)}`;

  return (
    <section className="config" id="sur-mesure">
      <div className="wrap config-grid">
        <div className="config-copy">
          <h2>{t.h2}</h2>
          <p className="lede">{t.sub}</p>

          <fieldset>
            <legend>{t.shape}</legend>
            <div className="chips">
              {shapeIds.map((id) => (
                <label key={id} className="chip">
                  <input type="radio" name="shape" checked={shape === id} onChange={() => setShape(id)} />
                  <span>{t.shapes[id]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>{t.frame}</legend>
            <div className="chips">
              {frameIds.map((id) => (
                <label key={id} className="chip">
                  <input type="radio" name="frame" checked={frame === id} onChange={() => setFrame(id)} />
                  <span><b style={{ background: SWATCH[id] }} />{t.frames[id]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>{t.glass}</legend>
            <div className="chips">
              {glassIds.map((id) => (
                <label key={id} className="chip">
                  <input type="radio" name="glass" checked={glass === id} onChange={() => setGlass(id)} />
                  <span><b style={{ background: SWATCH[id] }} />{t.glasses[id]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>{t.options}</legend>
            <div className="chips">
              <label className="chip">
                <input type="checkbox" checked={led} onChange={(e) => setLed(e.target.checked)} />
                <span>{t.led}</span>
              </label>
              <label className="chip">
                <input type="checkbox" checked={fog} onChange={(e) => setFog(e.target.checked)} />
                <span>{t.fog}</span>
              </label>
            </div>
          </fieldset>
        </div>

        <DrawOnView className="config-art">
          <MirrorSketch shape={shape} frame={frame} glass={glass} led={led} label={t.alt}>
            <Sk pts={blob(280, 322, 214, 238, 72, 9)} fill="var(--sage)" w={0} i={3} />
          </MirrorSketch>
          <p className="hand config-summary" aria-live="polite">{summary}</p>
          <div className="actions">
            <a className="btn" href={`/${lang}/configurateur?${toQuery(normalize({ ...DEFAULT_SPEC, shape, frame, glass, led: led ? "back" : "none", antifog: fog }))}`}>{t.open3d}</a>
            <a className="btn btn-line" href={mail}>{t.cta}</a>
          </div>
        </DrawOnView>
      </div>
    </section>
  );
}
