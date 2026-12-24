import type { CSSProperties } from "react";
import type { MirrorShape, Wall } from "@/lib/boiserie";

/** each mirror in cm: its box and its outline, drawn in that box */
const MIRRORS: Record<Exclude<MirrorShape, "none">, { w: number; h: number; d: string }> = {
  round: { w: 90, h: 90, d: "M45 0A45 45 0 1 1 45 90A45 45 0 1 1 45 0Z" },
  arch: { w: 76, h: 128, d: "M0 128V38A38 38 0 0 1 76 38V128Z" },
  capsule: { w: 62, h: 128, d: "M0 31A31 31 0 0 1 62 31V97A31 31 0 0 1 0 97Z" },
  organic: { w: 92, h: 108, d: "M30 5C52 -5 79 3 87 27C95 50 92 75 77 92C62 109 33 112 16 97C-1 82 -3 58 5 38C10 24 17 11 30 5Z" },
};

/** the outline alone, for the buttons that pick a shape */
export function ShapeIcon({ shape }: { shape: MirrorShape }) {
  if (shape === "none") return <svg viewBox="0 0 24 32" aria-hidden="true"><path d="M4 28 20 4" /></svg>;
  const m = MIRRORS[shape];
  return <svg viewBox={`-3 -3 ${m.w + 6} ${m.h + 6}`} aria-hidden="true"><path d={m.d} vectorEffect="non-scaling-stroke" /></svg>;
}

function Mirror({ shape }: { shape: Exclude<MirrorShape, "none"> }) {
  const { w, h, d } = MIRRORS[shape];
  return (
    <svg className="ws-mirror" viewBox={`0 0 ${w} ${h}`} style={{ "--mw": w, "--mh": h } as CSSProperties} aria-hidden="true">
      <defs>
        <clipPath id="ws-glass"><path d={d} /></clipPath>
        <linearGradient id="ws-shine" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0.3" stopColor="#fff" stopOpacity="0" /><stop offset="0.42" stopColor="#fff" stopOpacity="0.34" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.06" /><stop offset="0.56" stopColor="#fff" stopOpacity="0.2" /><stop offset="0.66" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="ws-halo" d={d} />
      <g clipPath="url(#ws-glass)">
        <rect width={w} height={h} fill="#cfc8bd" />
        <image href="/materials/reflection.webp" x={-w * 0.1} y={-h * 0.05} width={w * 1.2} height={h * 1.25} preserveAspectRatio="xMidYMid slice" opacity="0.85" />
        <rect width={w} height={h} fill="url(#ws-shine)" />
      </g>
      <path className="ws-rim" d={d} />
    </svg>
  );
}

/**
 * The wall, drawn to scale: `--u` is one centimetre (boiserie.css), the room is 265 cm high. Real wood
 * textures and light, no 3D and no picture to wait for, so a tap changes it at once.
 */
export function WallScene({ wall }: { wall: Wall }) {
  const tv = wall.work === "tv";
  const boxes = Math.max(2, Math.round(wall.width / 62));
  return (
    <div className="ws" data-work={wall.work} data-panel={wall.panel} data-wood={wall.wood} style={{ "--w": wall.width } as CSSProperties}>
      <div className="ws-floor" />
      <div className="ws-panel">
        <span className="ws-wood" />
        {wall.panel === "frames" && <span className="ws-frames">{Array.from({ length: boxes }, (_, i) => <i key={i} />)}</span>}
        <span className="ws-cove" />
      </div>
      {tv ? <span className="ws-tv" /> : wall.mirror !== "none" && <Mirror shape={wall.mirror} />}
      {wall.unit && (
        <div className="ws-unit">
          <span className="ws-unit-glow" />
          <span className="ws-unit-box"><i /><i />{tv && <i />}</span>
          <svg className="ws-vase" viewBox="0 0 44 78" aria-hidden="true">
            <g fill="none" stroke="#6e6047" strokeWidth="0.7" strokeLinecap="round">
              <path d="M21 50C20 34 14 22 8 11M21 50C22 32 24 18 23 3M22 50C25 36 32 25 38 17M20 40C17 34 12 31 7 29M23 34C27 29 30 24 31 17" />
            </g>
            <g fill="#a08a62"><circle cx="8" cy="11" r="1.7" /><circle cx="6" cy="16" r="1.2" /><circle cx="23" cy="3" r="1.8" /><circle cx="21" cy="9" r="1.2" /><circle cx="38" cy="17" r="1.7" /><circle cx="35" cy="22" r="1.2" /><circle cx="7" cy="29" r="1.4" /><circle cx="31" cy="17" r="1.5" /><circle cx="14" cy="24" r="1.1" /></g>
            <path d="M17 47H27C27 52 34 55 34 64C34 72 29 78 22 78C15 78 10 72 10 64C10 55 17 52 17 47Z" fill="#d8d0c3" />
            <path d="M25 47H27C27 52 34 55 34 64C34 72 29 78 22 78C29 74 30 58 25 47Z" fill="#a99e8e" />
          </svg>
          <span className="ws-books"><i /><i /><i /></span>
        </div>
      )}
      <div className="ws-dusk" />
      <div className="ws-light" />
    </div>
  );
}
