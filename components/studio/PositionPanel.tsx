"use client";

import { LIMITS, heightRange, mountIds, slideRange } from "@/lib/mirror";
import { mountKey } from "@/lib/rooms";
import { type Locale, dicts } from "@/lib/site";
import { type AlignMode, align, alignModes, arrangements, distances, furnitureOf, wallOf } from "@/lib/placement";
import { Choice, Fold, Slider, Toggle } from "./controls";
import { PL } from "./studioCopy";
import { ROT_MAX, type StudioState } from "./useStudioState";

/** where the piece hangs on the wall: mount, align buttons, position in cm, snapping */
export function PositionPanel({ lang, st }: { lang: Locale; st: StudioState }) {
  const s = dicts[lang].studio;
  const p = PL[lang].pos;
  const { spec, set, piece, box, moveTo, rot, setRot, snapOn, setSnapOn } = st;
  if (!box) return null;
  const WALL = wallOf(spec);
  const furniture = furnitureOf(spec.room, WALL);
  const upright = !!piece || spec.mount === "wall";
  // the ranges the box can take: the mirror's own rules, or the wall's margins for a piece
  const [xMin, xMax] = piece ? [-(WALL.width / 2 - WALL.margin - box.w / 2), WALL.width / 2 - WALL.margin - box.w / 2] : [-slideRange(spec), slideRange(spec)];
  const [yMin, yMax] = piece ? [WALL.margin, WALL.height - WALL.margin - box.h] : heightRange(spec);
  const off = piece ? 0 : box.x - spec.x; // a set of mirrors: the box's middle is not the first mirror's
  const x = Math.round(box.x), y = Math.round(box.y);
  const modes = alignModes.filter((m) => (m === "furniture" ? !!furniture : upright || ["left", "centre", "right"].includes(m)));
  const d = distances(box, furniture, WALL);
  return (
    <>
      {!piece && (
        <Fold step="position" id="mount" title={s.mount} value={s.mounts[mountKey(spec.mount, spec.room)]}>
          <Choice name="mount" ids={mountIds} value={spec.mount} label={(id) => s.mounts[mountKey(id, spec.room)]} onPick={(mount) => set({ mount })} />
        </Fold>
      )}
      {!piece && spec.qty > 1 && (
        <Fold step="position" id="layout" title={p.arr} value={spec.mount === "wall" ? p.arrs[spec.arr] : `${spec.gap} cm`}>
          {spec.mount === "wall" && (
            <Choice name="arr" ids={arrangements} value={spec.arr} label={(id) => p.arrs[id]} onPick={(arr) => set({ arr })} />
          )}
          <Slider typed label={p.gap} value={spec.gap} min={LIMITS.gap[0]} max={LIMITS.gap[1]} step={LIMITS.step} onChange={(gap) => set({ gap })} />
        </Fold>
      )}
      <Fold step="position" id="align" title={p.align} value="" open>
        <div className="chips align-chips">
          {modes.map((m: AlignMode) => (
            <button key={m} type="button" className="chip" data-align={m} onClick={() => moveTo(align(box, m, furniture, WALL))}>
              <span>{p.modes[m]}</span>
            </button>
          ))}
        </div>
      </Fold>
      <Fold step="position" id="where" title={s.where} value={`${x === 0 ? PL[lang].art.centred : `${x} cm`} · ${y} cm`}>
        <Slider typed label={p.x} value={x} min={Math.round(xMin + off)} max={Math.round(xMax + off)} onChange={(n) => moveTo({ ...box, x: n })} />
        {piece && <Slider typed label={p.tilt} unit="°" value={rot} min={-ROT_MAX} max={ROT_MAX} onChange={setRot} />}
        {upright && <Slider typed label={p.y} value={y} min={Math.round(yMin)} max={Math.round(yMax)} onChange={(n) => moveTo({ ...box, y: n })} />}
        <p className="studio-note pos-distances">
          {`${p.floor} ${d.floor} cm · ${p.ceiling} ${d.ceiling} cm`}{d.furniture !== null && ` · ${p.furniture} ${d.furniture} cm`}
        </p>
        <Toggle on={snapOn} label={p.snap} onChange={setSnapOn} />
        <p className="studio-note">{p.keys}</p>
      </Fold>
    </>
  );
}
