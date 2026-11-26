"use client";

import { describe, MAX_PEOPLE, PERSON, PRESETS, presetIds, standDistance, visibleRange } from "@/lib/visibility";
import { type Locale, dicts } from "@/lib/site";
import { Slider, Toggle } from "./controls";
import type { StudioState } from "./useStudioState";

/** "Me in front of it": up to three people, how much of themselves each one sees, and the view through their eyes */
export function PeoplePanel({ lang, st }: { lang: Locale; st: StudioState }) {
  const s = dicts[lang].studio;
  const { spec, people, view, show, lookThrough, setHeight, addPerson, removePerson, setFront } = st;
  const nf = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const metres = (cm: number) => `${new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cm / 100)} m`;
  const distance = standDistance(spec.room);
  return (
    <fieldset className="people">
      <legend>{s.groups.people}</legend>
      {people.heights.map((h, i) => (
        <fieldset key={i} className="person">
          <legend>{s.people.person(i + 1)}</legend>
          {people.heights.length > 1 && (
            <label className="chip">
              <input type="radio" name="front" checked={people.active === i} onChange={() => setFront(i)} />
              <span>{s.people.front}</span>
            </label>
          )}
          <Slider label={s.people.height} value={h} min={PERSON.min} max={PERSON.max} step={PERSON.step} onChange={(cm) => setHeight(i, cm)} />
          <div className="chips">
            {presetIds.map((id) => (
              <label key={id} className="chip">
                <input type="radio" name={`preset-${i}`} checked={h === PRESETS[id]} onChange={() => setHeight(i, PRESETS[id])} />
                <span>{s.people.presets[id]} · {PRESETS[id]}</span>
              </label>
            ))}
          </div>
          <p className="person-seen" aria-live="polite">{s.people.seen(metres(h), describe(visibleRange(spec, h, distance), h))}</p>
          {people.heights.length > 1 && (
            <button type="button" className="text-btn" onClick={() => removePerson(i)}>{s.people.remove}</button>
          )}
        </fieldset>
      ))}
      {people.heights.length < MAX_PEOPLE && (
        <button type="button" className="text-btn" onClick={addPerson}>{s.people.add}</button>
      )}
      <div className="chips gap-top">
        <Toggle on={view.figure} label={s.people.show} onChange={(figure) => { show({ figure }); if (!figure) lookThrough(false); }} />
        <Toggle on={people.eye} label={s.people.eye} onChange={lookThrough} />
      </div>
      <p className="studio-note">{s.people.stand(`${nf.format(distance)} m`)}</p>
    </fieldset>
  );
}
