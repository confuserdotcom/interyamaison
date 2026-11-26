"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";
import { type Contour, type CustomShape as Shape, type Limits, MAX_FILE, type Problem, type Pt, type Widened, fromStroke, makeShape, readDesign } from "@/lib/customOutline";
import { dicts } from "@/lib/site";

type Strings = (typeof dicts)["fr"]["studio"]["custom"];

/** What to say about a design that cannot be made. */
export function problemText(s: Strings, p: Problem | { code: "big" | "unreadable" }) {
  if (p.code === "pieces") return s.problems.pieces("detail" in p && p.detail ? p.detail : 2);
  return s.problems[p.code];
}

/**
 * The visitor's own outline: a file read in the browser (it is never sent
 * anywhere), or a shape drawn with a finger or the mouse.
 */
export function CustomShape({ s, width, limits, onShape }: {
  s: Strings; width: number; limits: Limits; onShape: (shape: Shape, width: number) => void;
}) {
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [drawing, setDrawing] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const take = (contours: Contour[] | null) => {
    if (!contours) return setNote({ ok: false, text: problemText(s, { code: "unreadable" }) });
    const r = makeShape(contours, width, limits);
    if (!r.ok) return setNote({ ok: false, text: problemText(s, r.problem) });
    const height = Math.round((r.width * heightOf(r.shape)) / widthOf(r.shape));
    const widened: Record<Exclude<Widened, null>, string> = { size: s.widened.size(r.width), bit: s.widened.bit(r.width) };
    setNote({ ok: true, text: [s.ready(r.width, height), r.widened ? widened[r.widened] : ""].filter(Boolean).join(" ") });
    onShape(r.shape, r.width);
    return true;
  };

  const read = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_FILE) return setNote({ ok: false, text: problemText(s, { code: "big" }) });
    const text = await f.text();
    take(readDesign(f.name, text));
    // the same file can be picked again after a fix
    if (file.current) file.current.value = "";
  };

  return (
    <div className="custom-shape">
      <p className="studio-note">{s.intro}</p>
      <div className="chips">
        <label className="chip custom-file">
          <input ref={file} type="file" accept=".svg,.dxf,image/svg+xml,image/vnd.dxf" onChange={(e) => read(e.target.files?.[0])} />
          <span>{s.file}</span>
        </label>
        <button type="button" className="chip" aria-expanded={drawing} onClick={() => setDrawing((d) => !d)}>
          <span>{s.draw}</span>
        </button>
      </div>
      {drawing && <DrawPad s={s} onDone={(stroke) => { if (take(fromStroke(stroke)) === true) setDrawing(false); }} onCancel={() => setDrawing(false)} />}
      <p className={`custom-note${note && !note.ok ? " is-problem" : ""}`} role={note && !note.ok ? "alert" : "status"}>{note?.text}</p>
    </div>
  );
}

const span = (mm: Pt[], k: 0 | 1) => Math.max(...mm.map((p) => p[k])) - Math.min(...mm.map((p) => p[k]));
const widthOf = (shape: Shape) => span(shape.mm, 0);
const heightOf = (shape: Shape) => span(shape.mm, 1);

/** A square to draw in: one stroke, shown as it is drawn. */
function DrawPad({ s, onDone, onCancel }: { s: Strings; onDone: (stroke: Pt[]) => void; onCancel: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<Pt[]>([]);
  const down = useRef(false);
  const [has, setHas] = useState(false);

  const paint = () => {
    const c = canvas.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const dpr = window.devicePixelRatio || 1;
    const { width, height } = c.getBoundingClientRect();
    if (c.width !== Math.round(width * dpr)) { c.width = Math.round(width * dpr); c.height = Math.round(height * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, width, height);
    const pts = stroke.current;
    if (pts.length < 2) return;
    g.lineWidth = 3;
    g.lineJoin = g.lineCap = "round";
    g.strokeStyle = getComputedStyle(c).color;
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts.slice(1)) g.lineTo(x, y);
    // where it will close
    if (!down.current) g.closePath();
    g.stroke();
  };
  useEffect(paint);

  const at = (e: PointerEvent<HTMLCanvasElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  return (
    <div className="draw-pad">
      <p className="studio-note">{s.drawHint}</p>
      <canvas
        ref={canvas} className="draw-canvas" role="img" aria-label={s.drawPad}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); down.current = true; stroke.current = [at(e)]; setHas(false); paint(); }}
        onPointerMove={(e) => { if (!down.current) return; stroke.current.push(at(e)); paint(); }}
        onPointerUp={() => { down.current = false; setHas(stroke.current.length > 8); paint(); }}
        onPointerCancel={() => { down.current = false; paint(); }}
      />
      <div className="chips">
        <button type="button" className="chip is-on" disabled={!has} onClick={() => onDone(stroke.current)}><span>{s.use}</span></button>
        <button type="button" className="text-btn" onClick={() => { stroke.current = []; setHas(false); paint(); }}>{s.clear}</button>
        <button type="button" className="text-btn" onClick={onCancel}>{s.cancel}</button>
      </div>
    </div>
  );
}
