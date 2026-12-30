import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { type MirrorShape, type Wall, finishPaint, isPale } from "@/lib/boiserie";
import { type Front, type Layout, type Prop, type Rect, frontStyle } from "@/lib/boiserie/layout";
import { outline } from "@/lib/mirror";
import type { Locale } from "@/lib/site";

/** an outline of the 3D studio as a path in its own box, in cm */
const path = (s: "halfmoon" | "rect" | "drop" | "cloud", w: number, h: number) => ({ w, h, d: `M${outline(s, w, h, 72).map(([x, y]) => `${(x * 100 + w / 2).toFixed(1)} ${(h / 2 - y * 100).toFixed(1)}`).join("L")}Z` });
/** each mirror in cm: its box and its outline, drawn in that box */
const MIRRORS: Record<Exclude<MirrorShape, "none">, { w: number; h: number; d: string }> = {
  round: { w: 90, h: 90, d: "M45 0A45 45 0 1 1 45 90A45 45 0 1 1 45 0Z" },
  arch: { w: 76, h: 128, d: "M0 128V38A38 38 0 0 1 76 38V128Z" },
  capsule: { w: 62, h: 128, d: "M0 31A31 31 0 0 1 62 31V97A31 31 0 0 1 0 97Z" },
  organic: { w: 92, h: 108, d: "M30 5C52 -5 79 3 87 27C95 50 92 75 77 92C62 109 33 112 16 97C-1 82 -3 58 5 38C10 24 17 11 30 5Z" },
  halfmoon: path("halfmoon", 60, 120), rect: path("rect", 100, 70), drop: path("drop", 65, 100), cloud: path("cloud", 110, 75),
};

/** the outline alone, for the buttons that pick a shape */
export function ShapeIcon({ shape }: { shape: MirrorShape }) {
  if (shape === "none") return <svg viewBox="0 0 24 32" aria-hidden="true"><path d="M4 28 20 4" /></svg>;
  const m = MIRRORS[shape];
  return <svg viewBox={`-3 -3 ${m.w + 6} ${m.h + 6}`} aria-hidden="true"><path d={m.d} vectorEffect="non-scaling-stroke" /></svg>;
}

/** a rectangle in cm, placed by boiserie.css (.ws-at) */
const at = (r: Rect, more: Record<string, string | number> = {}) => ({ "--x": r.x, "--y": r.y, "--rw": r.w, "--rh": r.h, ...more }) as CSSProperties;

function Mirror({ shape, on }: { shape: Exclude<MirrorShape, "none">; on: Prop }) {
  const { w, h, d } = MIRRORS[shape];
  return (
    <svg className="ws-mirror ws-at" data-shape={shape} viewBox={`0 0 ${w} ${h}`} style={at({ x: on.x - w / 2, y: on.y - h / 2, w, h })} aria-hidden="true">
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

function Vase({ on }: { on: Prop }) {
  return (
    <svg className="ws-at ws-prop" viewBox="0 0 44 78" style={at(on)} aria-hidden="true">
      <defs>
        <radialGradient id="ws-ceramic" cx="30%" cy="32%" r="72%">
          <stop stopColor="#fff9ed" /><stop offset=".58" stopColor="#d4c7b3" /><stop offset="1" stopColor="#88715a" />
        </radialGradient>
      </defs>
      <g fill="none" stroke="#6e6047" strokeWidth="0.7" strokeLinecap="round">
        <path d="M21 50C20 34 14 22 8 11M21 50C22 32 24 18 23 3M22 50C25 36 32 25 38 17M20 40C17 34 12 31 7 29M23 34C27 29 30 24 31 17" />
      </g>
      <g fill="#a08a62"><circle cx="8" cy="11" r="1.7" /><circle cx="6" cy="16" r="1.2" /><circle cx="23" cy="3" r="1.8" /><circle cx="21" cy="9" r="1.2" /><circle cx="38" cy="17" r="1.7" /><circle cx="35" cy="22" r="1.2" /><circle cx="7" cy="29" r="1.4" /><circle cx="31" cy="17" r="1.5" /><circle cx="14" cy="24" r="1.1" /></g>
      <path d="M17 47H27C27 52 34 55 34 64C34 72 29 78 22 78C15 78 10 72 10 64C10 55 17 52 17 47Z" fill="url(#ws-ceramic)" />
      <ellipse cx="22" cy="47" rx="5" ry="1" fill="#655644" />
    </svg>
  );
}

/** what stands around the piece, to read its size: never part of the order */
function Around({ on, wall }: { on: Prop; wall: Wall }) {
  switch (on.kind) {
    case "mirror": return wall.mirror === "none" ? null : <Mirror shape={wall.mirror} on={on} />;
    case "vase": return <Vase on={on} />;
    case "tv": return <span className="ws-at ws-tv" style={at(on)} />;
    case "books": return <span className="ws-at ws-books" style={at(on)}><i /><i /><i /></span>;
    case "hood": return <span className="ws-at ws-hood" style={at(on)} />;
    case "bed": return (
      <svg className="ws-at ws-front-prop" viewBox="0 0 180 58" preserveAspectRatio="none" style={at(on)} aria-hidden="true">
        <rect x="2" y="26" width="176" height="30" rx="3" fill="#cfc4b4" /><rect x="0" y="18" width="180" height="26" rx="7" fill="#efe9df" />
        <path d="M0 34C40 30 140 30 180 34V46C180 50 176 52 172 52H8C4 52 0 50 0 46Z" fill="#b9a892" />
        <rect x="16" y="2" width="66" height="24" rx="9" fill="#f7f3ec" /><rect x="98" y="2" width="66" height="24" rx="9" fill="#f7f3ec" />
      </svg>
    );
    case "chair": return (
      <svg className="ws-at ws-front-prop" viewBox="0 0 50 88" style={at(on)} aria-hidden="true">
        <path d="M8 88 13 48M42 88 37 48" stroke="#3a2c21" strokeWidth="2.6" strokeLinecap="round" /><rect x="7" y="42" width="36" height="8" rx="4" fill="#d9cdbb" /><path d="M10 4C20 0 30 0 40 4L38 32C30 35 20 35 12 32Z" fill="#e6dccb" />
      </svg>
    );
    case "basin": return (
      <svg className="ws-at ws-prop" viewBox="0 0 46 13" overflow="visible" style={at(on)} aria-hidden="true">
        <path d="M0 0H46C46 9 40 13 33 13H13C6 13 0 9 0 0Z" fill="#efe9df" /><path d="M0 0H46V1.6H0Z" fill="#cfc4b4" /><path d="M23 0V-13C23 -17 29 -17 29 -13V-9" fill="none" stroke="#b08d57" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
}

const NAMES = {
  fr: { door: "Porte", slide: "Porte coulissante", glass: "Porte vitrée", mirrored: "Porte miroir", drawer: "Tiroir" },
  en: { door: "Door", slide: "Sliding door", glass: "Glass door", mirrored: "Mirror door", drawer: "Drawer" },
};

/** a door, a panel or a drawer: a tap opens it. What is behind is drawn under its leaf */
function Opening({ f, i, wall, open, lang, onToggle }: { f: Front; i: number; wall: Wall; open: boolean; lang: Locale; onToggle: () => void }) {
  return (
    <button
      type="button" className="ws-at ws-front" style={at(f)} data-kind={f.kind} data-side={f.side} data-opening={wall.opening} data-open={open} data-soft={wall.storage.includes("soft")}
      aria-expanded={open} aria-label={`${NAMES[lang][f.kind]} ${i + 1}`} onClick={onToggle}
    >
      <span className="ws-well" data-inside={f.kind === "drawer" ? "drawer" : f.inside} />
      <span className="ws-leaf ws-face" data-panel={frontStyle(wall)} data-pale={isPale(wall.wood)}><span className="ws-grip" /></span>
    </button>
  );
}

/**
 * The piece, drawn to scale from its layout (lib/boiserie/layout.ts): `--u` is one centimetre
 * (boiserie.css). Real textures and light, no 3D and no picture to wait for, so a tap changes it at once.
 */
export function WallScene({ wall, plan, open, lang, onToggle, children }: { wall: Wall; plan: Layout; open: ReadonlySet<string>; lang: Locale; onToggle: (id: string) => void; /** what is laid over the piece, at its scale: the grid */ children?: ReactNode }) {
  const boxes = Math.max(2, Math.round(wall.width / 62));
  const has = (l: Wall["light"][number]) => wall.light.includes(l);
  const lit = plan.panel ?? { x: 0, y: 0, w: plan.w, h: plan.h };
  return (
    <div className="ws" data-work={wall.work} data-panel={wall.panel} data-wood={wall.wood} data-around={wall.light.includes("around")}
      style={{ "--w": wall.width, "--view": plan.view, "--paint": finishPaint(wall.wood) } as CSSProperties}>

      <Image suppressHydrationWarning className="ws-room" src="/materials/wall-room.webp" width={1600} height={603} unoptimized loading="lazy" alt="" />

      <div className="ws-piece" key={wall.work}>
        {wall.work === "cuisine" && <span className="ws-at ws-backsplash" style={at({ x: 0, y: 90, w: plan.boards[0].w, h: 55 })} />}
        {(wall.work === "commode" || wall.work === "cuisine") && (
          <span className="ws-at ws-plinth" style={at({ x: 1, y: 0, w: plan.w - 2, h: plan.bodies[0].y })} />
        )}
        {/* behind the wood: the light spills round it onto the wall */}
        {plan.panel && has("edge") && <span className="ws-at ws-edge" style={at(plan.panel)} />}
        {plan.panel && has("floor") && <span className="ws-at ws-floor" style={at({ x: 0, y: 0, w: plan.w, h: 0 })} />}
        {plan.panel && (
          <div className="ws-at ws-panel" style={at(plan.panel)}>
            <span className="ws-face ws-wood" data-panel={wall.panel} data-pale={isPale(wall.wood)} />
            {(wall.panel === "frames" || wall.panel === "dado") && <span className="ws-frames">{Array.from({ length: boxes }, (_, i) => <i key={i} />)}</span>}
          </div>
        )}
        {plan.lines.map((r, i) => <span key={`l${i}`} className="ws-at ws-line" style={at(r)} />)}
        {has("tv") && plan.props.filter((p) => p.kind === "tv").map((p) => <span key="tvglow" className="ws-at ws-tvglow" style={at(p)} />)}
        {plan.under.map((r, i) => <span key={`u${i}`} className="ws-at ws-under" style={at(r)} />)}
        {plan.bodies.map((r, i) => <span key={`b${i}`} className="ws-at ws-body" style={at(r)} />)}
        {plan.bays.map((r, i) => (
          <span key={`o${i}`} className="ws-at ws-bay" data-lit={r.lit} data-rail={r.rail || undefined} data-glass={r.glass || undefined} style={at(r)}>
            {Array.from({ length: r.shelves }, (_, k) => <i key={k} style={{ bottom: `${((k + 1) * 100) / (r.shelves + 1)}%` }} />)}
          </span>
        ))}
        {plan.boards.map((r, i) => <span key={`s${i}`} className="ws-at ws-board" style={at(r)} />)}
        {has("top") && <span className="ws-at ws-cove" style={at(lit)} />}
        {plan.props.filter((p) => p.kind !== "bed" && p.kind !== "chair").map((p) => <Around key={p.kind} on={p} wall={wall} />)}
        {plan.fronts.map((f, i) => <Opening key={f.id} f={f} i={i} wall={wall} lang={lang} open={open.has(f.id)} onToggle={() => onToggle(f.id)} />)}
        {plan.props.filter((p) => p.kind === "bed" || p.kind === "chair").map((p) => <Around key={p.kind} on={p} wall={wall} />)}
        {children}
      </div>

    </div>
  );
}
