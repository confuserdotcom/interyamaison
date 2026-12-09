"use client";

import { useRef, useState } from "react";
import { type Contour, type CustomShape as Shape, type Fixes, type Imported, type Limits, MAX_FILE, type Problem, type Pt, readDesign, readOutlines, shapeFrom } from "@/lib/customOutline";
import { dicts } from "@/lib/site";

type Strings = (typeof dicts)["fr"]["studio"]["custom"];
type Made = Extract<Imported, { ok: true }>;

/** What to say about a design that cannot be made. */
export function problemText(s: Strings, p: Problem | { code: "big" | "unreadable" }) {
  if (p.code === "pieces") return s.problems.pieces("detail" in p && p.detail ? p.detail : 2);
  return s.problems[p.code];
}

/** A file read: the outlines it offers, what was put right on the way in, and the one picked. */
type Read = { outlines: Pt[][]; fixes: Fixes; pick: number };

/**
 * The visitor's own outline: an SVG or DXF file read in the browser (it is
 * never sent anywhere). Drawing by hand was removed (CON-68): a shape drawn
 * with a finger was rarely clean enough to cut. Links and saved designs that
 * hold a drawn shape still open, since the shape is stored as points.
 *
 * A file is not used straight away (CON-70): a preview shows the outline read
 * and the shape that will be cut, says what was put right (small gaps closed,
 * specks ignored, inside curves too tight for the bit smoothed and marked),
 * and lets the client pick one shape when the file holds several. "Use this
 * shape" puts it on the mirror.
 */
export function CustomShape({ s, width, limits, onShape }: {
  s: Strings; width: number; limits: Limits; onShape: (shape: Shape, width: number) => void;
}) {
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [read, setRead] = useState<Read | null>(null);
  const file = useRef<HTMLInputElement>(null);
  // the picked outline at the width set now: what "use" would keep
  const made = read ? shapeFrom(read.outlines[read.pick], width, limits) : null;

  const take = (contours: Contour[] | null) => {
    setRead(null);
    if (!contours) return setNote({ ok: false, text: problemText(s, { code: "unreadable" }) });
    const r = readOutlines(contours);
    if (!r.ok) return setNote({ ok: false, text: problemText(s, r.problem) });
    setNote(null);
    setRead({ outlines: r.outlines, fixes: r.fixes, pick: 0 });
  };

  const read_ = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_FILE) { setRead(null); return setNote({ ok: false, text: problemText(s, { code: "big" }) }); }
    const text = await f.text();
    take(readDesign(f.name, text));
    // the same file can be picked again after a fix
    if (file.current) file.current.value = "";
  };

  const use = () => {
    if (!made?.ok) return;
    onShape(made.shape, made.width);
    setNote({ ok: true, text: [s.ready(made.width, heightCm(made)), made.widened ? s.widened.size(made.width) : ""].filter(Boolean).join(" ") });
    setRead(null);
  };

  const fixes = read && made?.ok ? [
    read.fixes.gaps ? s.gaps(read.fixes.gaps) : "",
    read.fixes.specks ? s.specks(read.fixes.specks) : "",
    made.smoothed.length ? s.smoothed(made.smoothed.length) : "",
    made.widened ? s.widened.size(made.width) : "",
  ].filter(Boolean) : [];

  return (
    <div className="custom-shape">
      <p className="studio-note">{s.intro}</p>
      <div className="chips">
        <label className="chip custom-file">
          <input ref={file} type="file" accept=".svg,.dxf,image/svg+xml,image/vnd.dxf" onChange={(e) => read_(e.target.files?.[0])} />
          <span>{s.file}</span>
        </label>
      </div>
      {read && (
        <section className="custom-preview" aria-label={s.preview}>
          {read.outlines.length > 1 && (
            <fieldset className="custom-pick">
              <legend className="studio-note">{s.several(read.outlines.length)}</legend>
              <FileView outlines={read.outlines} pick={read.pick} />
              <div className="chips">
                {read.outlines.map((_, i) => (
                  <label key={i} className="chip">
                    <input type="radio" name="custom-pick" checked={read.pick === i} onChange={() => setRead({ ...read, pick: i })} />
                    <span>{s.shapeN(i + 1)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {made?.ok && (
            <>
              <ShapeView made={made} label={s.previewHint} />
              <p className="studio-note">{s.previewHint} {s.atSize(made.width, heightCm(made))}</p>
            </>
          )}
          <ul className="custom-fixes" role="status">
            {fixes.map((t) => <li key={t}>{t}</li>)}
          </ul>
          {made && !made.ok && <p className="custom-problem" role="alert">{problemText(s, made.problem)}</p>}
          {made?.ok && <button type="button" className="btn btn--primary custom-use" onClick={use}>{s.use}</button>}
        </section>
      )}
      <p className={`custom-note${note && !note.ok ? " is-problem" : ""}`} role={note && !note.ok ? "alert" : "status"}>{note?.text}</p>
    </div>
  );
}

/** The outline read (light, dashed), the shape kept (dark), and each smoothed place (in colour, ringed so a small one shows). */
function ShapeView({ made, label }: { made: Made; label: string }) {
  const [x0, y0, w, h] = box([...made.read, ...made.shape.mm]);
  const pad = Math.max(w, h) * 0.06;
  return (
    <svg className="custom-view" viewBox={`${x0 - pad} ${y0 - pad} ${w + 2 * pad} ${h + 2 * pad}`} role="img" aria-label={label}>
      <path className="custom-kept" d={path(made.shape.mm)} />
      <path className="custom-read" d={path(made.read)} />
      {made.smoothed.map((run, i) => {
        const [rx, ry, rw, rh] = box(run);
        return (
          <g key={i}>
            <path className="custom-smoothed" d={path(run, false)} />
            <circle className="custom-mark" cx={rx + rw / 2} cy={ry + rh / 2} r={Math.max(rw, rh) / 2 + Math.max(w, h) * 0.03} />
          </g>
        );
      })}
    </svg>
  );
}

/** Every shape in the file where it lies, numbered like the choices, the picked one dark. */
function FileView({ outlines, pick }: { outlines: Pt[][]; pick: number }) {
  const [x0, y0, w, h] = box(outlines.flat());
  const size = Math.max(w, h), pad = size * 0.06;
  return (
    <svg className="custom-view" viewBox={`${x0 - pad} ${y0 - pad} ${w + 2 * pad} ${h + 2 * pad}`} aria-hidden="true">
      {outlines.map((o, i) => {
        const [ox, oy, ow, oh] = box(o);
        return (
          <g key={i}>
            <path className={i === pick ? "custom-kept" : "custom-read"} d={path(o)} />
            <text className="custom-num" x={ox + ow / 2} y={oy + oh / 2} fontSize={size * 0.08}>{i + 1}</text>
          </g>
        );
      })}
    </svg>
  );
}

const path = (pts: Pt[], close = true) => `M${pts.map(([x, y]) => `${+x.toFixed(1)} ${+y.toFixed(1)}`).join("L")}${close ? "Z" : ""}`;

/** left, top, width, height */
function box(pts: Pt[]): [number, number, number, number] {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  return [x0, y0, Math.max(...xs) - x0 || 1, Math.max(...ys) - y0 || 1];
}

/** the kept shape's height in cm at its width */
const heightCm = (made: Made) => { const [, , w, h] = box(made.shape.mm); return Math.round((made.width * h) / w); };
