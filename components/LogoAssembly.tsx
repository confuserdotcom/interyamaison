"use client";

import { type CSSProperties, type ReactNode, useCallback, useRef } from "react";
import { PIECES, assembleTargets } from "@/lib/logoAssembly";
import { scrollProgress } from "@/lib/scrollScene";
import { Rise } from "./Rise";
import { useScrollScene } from "./useScrollScene";

const target = (r: DOMRect, _vw: number, vh: number) => assembleTargets(scrollProgress(r.top, r.height, vh));

const GOLD = "#B5874A";
// the cut-outs that keep a hairline gap between neighbouring pieces, as in the logo files
const LATTICE = "M408,735A282,476 0 0 1 690,259V735Z";
const ARCH = "M384.5,780V276A156.5,156.5 0 0 1 697.5,276V735";
const BASE = "M360,735H880V780H360Z";
const BLOCK = "M880,225H1330V580A200,200 0 0 1 1130,780H880ZM935,270H993V735H935ZM1038,270H1285V585A150,150 0 0 1 1135,735H1038Z";
const DISK = "M250,440a135,135 0 1 0 270,0a135,135 0 1 0 -270,0Z";
const cut = (id: string, parts: ("lattice" | "frame" | "ring" | "disk")[]) => (
  <mask id={id} maskUnits="userSpaceOnUse" x="-400" y="-400" width="2400" height="2000">
    <rect x="-400" y="-400" width="2400" height="2000" fill="#fff" />
    <g fill="#000" stroke="#000">
      {parts.includes("lattice") && <path d={LATTICE} strokeWidth="28" />}
      {parts.includes("frame") && <>
        <path d={ARCH} strokeWidth="77" fill="none" />
        <path d={BASE} strokeWidth="28" />
        <path d={BLOCK} fillRule="evenodd" strokeWidth="28" />
      </>}
      {parts.includes("ring") && <circle cx="826" cy="600" r="191" />}
      {parts.includes("disk") && <path d={DISK} strokeWidth="28" />}
    </g>
  </mask>
);

/**
 * The mark's six pieces start spread over a cutting sheet and slide into
 * place one after the other as the reader scrolls past, like a mirror being
 * assembled at the bench. Not pinned. Under reduced motion the mark is shown
 * whole.
 */
export function LogoAssembly({ h2, sub, label }: { h2: string; sub: string; label: string }) {
  const root = useRef<HTMLElement>(null);
  const svg = useRef<SVGSVGElement>(null);

  const paint = useCallback((k: number[]) => {
    const el = root.current;
    if (!el) return;
    k.forEach((v, i) => el.style.setProperty(`--k${i}`, v.toFixed(3)));
    el.dataset.done = k.every((v) => v === 1) ? "1" : "0";
  }, []);

  useScrollScene(svg, target, paint, 0.22);

  const piece = (i: number, children: ReactNode, mask?: string) => {
    const p = PIECES[i];
    return (
      <g className="assemble-piece" data-piece={p.id} style={{ "--k": `var(--k${i})`, "--dx": p.dx, "--dy": p.dy, "--turn": p.turn } as CSSProperties}>
        <g mask={mask ? `url(#${mask})` : undefined}>{children}</g>
      </g>
    );
  };

  return (
    <section ref={root} className="page-block assemble" data-done="0">
      <div className="wrap assemble-grid">
        <div className="assemble-copy">
          <Rise text={h2} />
          <p className="lede">{sub}</p>
        </div>
        <svg ref={svg} className="assemble-svg" viewBox="-20 -150 1620 1100" role="img" aria-label={label}>
          <defs>
            <clipPath id="la-lat-clip"><path d={`${LATTICE}`} /></clipPath>
            {cut("la-m-dome", ["lattice", "frame", "ring", "disk"])}
            {cut("la-m-lattice", ["frame", "ring", "disk"])}
            {cut("la-m-frame", ["ring", "disk"])}
            {cut("la-m-ring", ["disk"])}
          </defs>
          {/* the cutting sheet the pieces come from; it fades once they are home */}
          <rect x="20" y="-110" width="1540" height="1020" rx="28" className="assemble-sheet" />
          {piece(0, <path d={BLOCK} fill={GOLD} fillRule="evenodd" />, "la-m-frame")}
          {piece(1, <>
            <path d={ARCH} stroke={GOLD} strokeWidth="49" fill="none" />
            <path d={BASE} fill={GOLD} />
          </>, "la-m-frame")}
          {piece(2, <>
            <g clipPath="url(#la-lat-clip)" stroke={GOLD} strokeWidth="9" fill="none">
              {[643, 596, 549, 502, 455].map((x) => <path key={x} d={`M${x},735V259`} />)}
              {[688, 641, 594, 547, 500, 453, 406, 359, 312, 265].map((y) => <path key={y} d={`M690,${y}H408`} />)}
            </g>
            <path d="M408,735A282,476 0 0 1 690,259" stroke={GOLD} strokeWidth="13" fill="none" />
          </>, "la-m-lattice")}
          {piece(3, <path d="M585,445a150,150 0 1 0 300,0a150,150 0 1 0 -300,0Z" fill={GOLD} />, "la-m-dome")}
          {piece(4, <circle cx="826" cy="600" r="158" stroke={GOLD} strokeWidth="38" fill="none" />, "la-m-ring")}
          {piece(5, <path d={DISK} fill={GOLD} />)}
        </svg>
      </div>
    </section>
  );
}
