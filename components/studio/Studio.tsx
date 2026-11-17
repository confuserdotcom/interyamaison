"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { LIMITS, type MirrorSpec, fromQuery, isRound, measure, mountIds, normalize, toQuery } from "@/lib/mirror";
import { CONTACT_EMAIL, type Locale, dicts, frameIds, glassIds, shapeIds } from "@/lib/site";

// three.js only loads here, when someone opens the configurator
const Scene = dynamic(() => import("./Scene"), { ssr: false });

const SWATCH: Record<string, string> = {
  brass: "var(--brass)", oak: "#C9A77C", walnut: "#7A5238", black: "var(--ink)",
  clear: "var(--sky)", bronze: "#E6CBAA", smoked: "#BDB7B2",
};

export function Studio({ lang }: { lang: Locale }) {
  const t = dicts[lang];
  const s = t.studio;
  const params = useSearchParams();
  const [spec, setSpec] = useState<MirrorSpec>(() => fromQuery(new URLSearchParams(params.toString())));
  const [steam, setSteam] = useState(false);

  const set = (patch: Partial<MirrorSpec>) => setSpec((cur) => normalize({ ...cur, ...patch }));

  // the link always describes what is on screen, so it can be shared as is
  useEffect(() => {
    window.history.replaceState(null, "", `?${toQuery(spec)}`);
  }, [spec]);

  const { glassArea, weightKg } = measure(spec);
  const nf = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const size = isRound(spec.shape) ? s.diameter(spec.width) : s.size(spec.width, spec.height);
  const summary = [
    t.config.summary(t.config.shapes[spec.shape], t.config.frames[spec.frame], t.config.glasses[spec.glass], spec.led, spec.antifog),
    size + ".",
    s.mounts[spec.mount] + ".",
  ].join(" ");

  const mail = () => {
    const body = `${summary}\n\n${window.location.href}`;
    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t.config.subject)}&body=${encodeURIComponent(body)}`;
  };

  return (
    <div className="studio">
      <div className="studio-view">
        <Scene spec={spec} steam={steam} fallback={<p className="studio-fallback">{s.noWebgl}</p>} />
        <p className="hand studio-hint" aria-hidden="true">{spec.mount === "wall" ? s.hintWall : s.hint}</p>
      </div>

      <form className="studio-panel" onSubmit={(e) => { e.preventDefault(); mail(); }}>
        <h1>{s.h1}</h1>

        <fieldset>
          <legend>{t.config.shape}</legend>
          <div className="chips">
            {shapeIds.map((id) => (
              <label key={id} className="chip">
                <input type="radio" name="shape" checked={spec.shape === id} onChange={() => set({ shape: id })} />
                <span>{t.config.shapes[id]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>{s.dimensions}</legend>
          <label className="slider">
            <span>{isRound(spec.shape) ? s.diameterLabel : s.width}</span>
            <input type="range" min={LIMITS.width[0]} max={LIMITS.width[1]} step={LIMITS.step} value={spec.width} onChange={(e) => set({ width: +e.target.value })} />
            <output>{spec.width} cm</output>
          </label>
          {!isRound(spec.shape) && (
            <label className="slider">
              <span>{s.height}</span>
              <input type="range" min={LIMITS.height[0]} max={LIMITS.height[1]} step={LIMITS.step} value={spec.height} onChange={(e) => set({ height: +e.target.value })} />
              <output>{spec.height} cm</output>
            </label>
          )}
        </fieldset>

        <fieldset>
          <legend>{t.config.frame}</legend>
          <div className="chips">
            {frameIds.map((id) => (
              <label key={id} className="chip">
                <input type="radio" name="frame" checked={spec.frame === id} onChange={() => set({ frame: id })} />
                <span><b style={{ background: SWATCH[id] }} />{t.config.frames[id]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>{t.config.glass}</legend>
          <div className="chips">
            {glassIds.map((id) => (
              <label key={id} className="chip">
                <input type="radio" name="glass" checked={spec.glass === id} onChange={() => set({ glass: id })} />
                <span><b style={{ background: SWATCH[id] }} />{t.config.glasses[id]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>{s.mount}</legend>
          <div className="chips">
            {mountIds.map((id) => (
              <label key={id} className="chip">
                <input type="radio" name="mount" checked={spec.mount === id} onChange={() => set({ mount: id })} />
                <span>{s.mounts[id]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>{t.config.options}</legend>
          <div className="chips">
            <label className="chip">
              <input type="checkbox" checked={spec.led} onChange={(e) => set({ led: e.target.checked })} />
              <span>{t.config.led}</span>
            </label>
            <label className="chip">
              <input type="checkbox" checked={spec.antifog} onChange={(e) => set({ antifog: e.target.checked })} />
              <span>{t.config.fog}</span>
            </label>
          </div>
          <label className="chip studio-steam">
            <input type="checkbox" checked={steam} onChange={(e) => setSteam(e.target.checked)} />
            <span>{s.steam}</span>
          </label>
        </fieldset>

        <div className="studio-sheet" aria-live="polite">
          <p className="hand">{summary}</p>
          <dl>
            <div><dt>{s.area}</dt><dd>{nf.format(glassArea)} m²</dd></div>
            <div><dt>{s.weight}</dt><dd>≈ {nf.format(weightKg)} kg</dd></div>
          </dl>
          <p className="studio-note">{s.weightNote}</p>
        </div>

        <button className="btn btn-big" type="submit">{t.config.cta}</button>
      </form>
    </div>
  );
}
