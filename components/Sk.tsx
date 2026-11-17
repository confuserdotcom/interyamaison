import type { CSSProperties } from "react";
import { type Pt, translate, wob } from "@/lib/sketch";

type Props = {
  pts: Pt[];
  closed?: boolean;
  seed?: number;
  amp?: number;
  /** stroke width; 0 draws the fill only */
  w?: number;
  c?: string;
  /** pastel fill, printed slightly off the line like a crayon that missed */
  fill?: string;
  /** second pencil pass */
  double?: boolean;
  dashed?: boolean;
  /** opaque fill: covers what is behind instead of tinting it */
  solid?: boolean;
  /** order in the draw-in sequence */
  i?: number;
};

/** One hand-drawn mark: an optional pastel fill and one or two pencil passes. */
export function Sk({
  pts, closed = false, seed = 1, amp = 1.4, w = 2.2, c = "var(--ink)",
  fill, double = true, dashed = false, solid = false, i = 0,
}: Props) {
  const style = { "--i": i } as CSSProperties;
  return (
    <g style={style}>
      {fill && (
        <path className={solid ? "sk-fill solid" : "sk-fill"} fill={fill} d={wob(translate(pts, 5, 6), seed + 3, amp * 1.8, true)} />
      )}
      {w > 0 && dashed && (
        <path className="sk-dash" stroke={c} strokeWidth={w} fill="none" d={wob(pts, seed, amp, closed)} />
      )}
      {w > 0 && !dashed && (
        <>
          <path className="sk-line" pathLength={1} stroke={c} strokeWidth={w} fill="none" d={wob(pts, seed, amp, closed)} />
          {double && (
            <path className="sk-line sk-line2" pathLength={1} stroke={c} strokeWidth={w * 0.8} fill="none" d={wob(pts, seed + 11, amp * 1.4, closed)} />
          )}
        </>
      )}
    </g>
  );
}
