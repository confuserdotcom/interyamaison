"use client";

import type { Locale } from "@/lib/site";
import { cameraViews } from "@/lib/camera";
import { PL } from "./studioCopy";
import { PeoplePanel } from "./PeoplePanel";
import type { StudioState } from "./useStudioState";

/** the camera's ready-made views (straight on, three-quarter either side, fit the piece, back home), and the people in front of a mirror */
export function CameraPanel({ lang, st }: { lang: Locale; st: StudioState }) {
  const c = PL[lang].cam;
  return (
    <>
    <fieldset>
      <legend>{c.legend}</legend>
      <div className="chips align-chips">
        {cameraViews.map((v) => (
          <button key={v} type="button" className="chip" data-view={v} onClick={() => st.look(v)}>
            <span>{c.views[v]}</span>
          </button>
        ))}
      </div>
    </fieldset>
    {!st.piece && <PeoplePanel lang={lang} st={st} />}
    </>
  );
}
