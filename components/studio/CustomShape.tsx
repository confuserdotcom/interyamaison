"use client";

import { useRef, useState } from "react";
import { type Contour, type CustomShape as Shape, type Limits, MAX_FILE, type Problem, type Pt, type Widened, makeShape, readDesign } from "@/lib/customOutline";
import { dicts } from "@/lib/site";

type Strings = (typeof dicts)["fr"]["studio"]["custom"];

/** What to say about a design that cannot be made. */
export function problemText(s: Strings, p: Problem | { code: "big" | "unreadable" }) {
  if (p.code === "pieces") return s.problems.pieces("detail" in p && p.detail ? p.detail : 2);
  return s.problems[p.code];
}

/**
 * The visitor's own outline: an SVG or DXF file read in the browser (it is
 * never sent anywhere). Drawing by hand was removed (CON-68): a shape drawn
 * with a finger was rarely clean enough to cut. Links and saved designs that
 * hold a drawn shape still open, since the shape is stored as points.
 */
export function CustomShape({ s, width, limits, onShape }: {
  s: Strings; width: number; limits: Limits; onShape: (shape: Shape, width: number) => void;
}) {
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const take = (contours: Contour[] | null) => {
    if (!contours) return setNote({ ok: false, text: problemText(s, { code: "unreadable" }) });
    const r = makeShape(contours, width, limits);
    if (!r.ok) return setNote({ ok: false, text: problemText(s, r.problem) });
    const height = Math.round((r.width * heightOf(r.shape)) / widthOf(r.shape));
    const widened: Record<Exclude<Widened, null>, string> = { size: s.widened.size(r.width), bit: s.widened.bit(r.width) };
    setNote({ ok: true, text: [s.ready(r.width, height), r.widened ? widened[r.widened] : ""].filter(Boolean).join(" ") });
    onShape(r.shape, r.width);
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
      </div>
      <p className={`custom-note${note && !note.ok ? " is-problem" : ""}`} role={note && !note.ok ? "alert" : "status"}>{note?.text}</p>
    </div>
  );
}

const span = (mm: Pt[], k: 0 | 1) => Math.max(...mm.map((p) => p[k])) - Math.min(...mm.map((p) => p[k]));
const widthOf = (shape: Shape) => span(shape.mm, 0);
const heightOf = (shape: Shape) => span(shape.mm, 1);
