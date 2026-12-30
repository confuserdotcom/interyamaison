import { useId } from "react";
import { NEON_FAMILY } from "@/components/neon/faces";
import { type Wood as Finish, finishColour, finishPaint } from "@/lib/boiserie";
import { type Rect, layout } from "@/lib/boiserie/layout";
import { lattice } from "@/lib/mashrabiya";
import { type MirrorSpec, FRAME_WIDTH, hasPanel, insetOutline, isOpen, outerOutline, shapeOutline, spacerPoints } from "@/lib/mirror";
import { iconOutlines } from "@/lib/neon/icons";
import { LAYOUT, lineInks } from "@/lib/neon/size";
import { neonText } from "@/lib/neon/spacing";
import { SLAT, SLAT_GAP } from "@/lib/placement";
import { ARTWORKS, ART_FRAME_HEX, type ArtSpec, type NeonSpec, PAPER_HEX, type PaperSpec, type PieceSpec, WOOD_HEX, type WoodSpec, madeOf, matOf, neonHex, neonIcon, neonSecondColor } from "@/lib/shop/pieces";

/*
 * A piece as the client composed it, drawn in SVG from its own choices: no 3D, no picture to wait
 * for. Two places use it: the lines of an order (components/shop/LinePic.tsx) and the wall shown when
 * a device has no 3D (components/studio/FlatView.tsx). One unit is one centimetre; each piece is
 * drawn in its own box, from its top left corner. The colours are the materials', not the site's.
 */

const FRAME: Record<string, string> = { brass: "#b08a4f", silver: "#c3c7cb", oak: "#c9a77c", walnut: "#7a5238", black: "#2b211c", none: "#b9c0c4" };
const GLASS: Record<string, [string, string]> = { clear: ["#f1f5f6", "#b9c6cb"], bronze: ["#ecd6bc", "#b58f68"], smoked: ["#c9c5c1", "#7d7772"] };
const LED: Record<string, string> = { warm: "#ffc777", neutral: "#ffe9c4", cool: "#dcecff" };

const line = (pts: readonly (readonly [number, number])[], close = true) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join("") + (close ? "Z" : "");

/** one mirror in a box of its width and height */
export function DrawnMirror({ spec }: { spec: MirrorSpec }) {
  const id = useId();
  const { width: w, height: h } = spec;
  // the outlines are in metres, centred, y up
  const at = ([x, y]: readonly [number, number]) => [w / 2 + x * 100, h / 2 - y * 100] as const;
  const path = (pts: [number, number][]) => line(pts.map(at));
  const panel = hasPanel(spec), framed = spec.frame !== "none";
  const frame = FRAME[spec.frame] ?? FRAME.none;
  const outer = outerOutline(spec, 72), glass = shapeOutline(spec, 72);
  const [light, dark] = GLASS[spec.glass] ?? GLASS.clear;
  const face = framed && !panel ? FRAME_WIDTH[spec.thickness] * 100 : 0.4;
  const led = spec.led === "none" ? null : LED[spec.tone] ?? LED.warm;
  return (
    <g>
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={light} /><stop offset="0.42" stopColor={dark} /><stop offset="0.5" stopColor={light} /><stop offset="0.62" stopColor={dark} /><stop offset="1" stopColor={light} />
        </linearGradient>
        <filter id={`${id}b`} x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation={led ? 7 : 2.5} /></filter>
      </defs>
      <path d={path(outer)} transform={led ? undefined : "translate(1.5 3)"} fill={led ?? "#000"} stroke={led ?? "none"} strokeWidth={led ? 10 : 0} opacity={led ? 0.95 : 0.28} filter={`url(#${id}b)`} />
      {panel && !isOpen(spec) && <path d={path(outer)} fill={frame} />}
      {panel && isOpen(spec) && (
        <g fill="none" stroke={frame}>
          <path d={path(outer)} strokeWidth={3} />
          {spacerPoints(spec, 72).map(([a, b], i) => { const p = at(a), q = at(b); return <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} strokeWidth={1.2} />; })}
        </g>
      )}
      <path d={path(glass)} fill={`url(#${id}g)`} stroke={frame} strokeWidth={face} strokeLinejoin="round" />
      {spec.double && framed && <path d={path(insetOutline(outer, panel ? 0.03 : 0.05))} fill="none" stroke={frame} strokeWidth={0.8} />}
      {spec.led === "front" && led && <path d={path(insetOutline(glass, 0.04))} fill="none" stroke={led} strokeWidth={1.6} />}
      {spec.led === "bulbs" && led && glass.filter((_, i) => i % 6 === 0).map((p, i) => <circle key={i} cx={at(p)[0]} cy={at(p)[1]} r={2.2} fill={led} />)}
    </g>
  );
}

function Neon({ p, w, h }: { p: NeonSpec; w: number; h: number }) {
  const id = useId();
  const edge = LAYOUT.margin * w, icon = neonIcon(p), second = neonSecondColor(p);
  const inks = lineInks(p.font, p.text);
  // the same layout as the 3D sign, in 1/100 of the letters' size: each line's baseline under the last
  const bases: number[] = [];
  inks.forEach((l, i) => bases.push(i ? bases[i - 1] + Math.max(LAYOUT.line, inks[i - 1].down + l.up + LAYOUT.between) : l.up));
  const tall = inks.length ? bases[bases.length - 1] + inks[inks.length - 1].down : 100;
  const side = icon ? Math.min(tall, LAYOUT.iconSide) : 0;
  const words = Math.max(1, ...inks.map((l) => l.w)), all = words + (icon ? side + LAYOUT.iconGap : 0);
  const k = Math.min((w - 2 * edge) / all, (h - edge) / tall);
  const first = icon && p.iconAt === "start";
  const x0 = (w - all * k) / 2, y0 = (h - tall * k) / 2;
  const mid = x0 + (words / 2 + (first ? side + LAYOUT.iconGap : 0)) * k;
  const colour = neonHex(p.color), thick = Math.max(0.5, 3.2 * k);
  const tube = (glow: boolean) => (
    <g fill="none" strokeLinejoin="round" strokeLinecap="round">
      {inks.map((l, i) => {
        const c = i && second ? neonHex(second) : colour;
        return (
          <text key={i} x={mid} y={y0 + bases[i] * k} textAnchor="middle" fontSize={100 * k} fontWeight={p.font === "sans" ? 300 : 400} style={{ fontFamily: NEON_FAMILY[p.font] }}
            fill={glow ? c : `color-mix(in srgb, ${c} 45%, #fff)`} stroke={glow ? c : "none"} strokeWidth={glow ? thick : 0}>
            {neonText(p.font, l.text)}
          </text>
        );
      })}
      {icon && iconOutlines(icon).map((o, i) => (
        <path key={i} strokeWidth={glow ? thick * 2 : thick} stroke={glow ? colour : `color-mix(in srgb, ${colour} 45%, #fff)`}
          d={line(o.map(([x, y]) => [x0 + ((first ? 0 : words + LAYOUT.iconGap) + x * side) * k, y0 + ((tall - side) / 2 + y * side) * k] as const))} />
      ))}
    </g>
  );
  return (
    <g>
      <defs><filter id={`${id}n`} x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation={Math.max(1.5, h * 0.09)} /></filter></defs>
      {p.backing !== "cut" && <rect width={w} height={h} rx={1.5} fill={p.backing === "black" ? "#14110f" : "#fff"} fillOpacity={p.backing === "black" ? 0.92 : 0.1} stroke="#fff" strokeOpacity={0.22} strokeWidth={0.4} />}
      {/* the client's own drawing is only at the atelier: its size and colour, with a mark in its place */}
      {p.image ? <image href={p.image} x={edge} y={edge} width={w - 2 * edge} height={h - 2 * edge} preserveAspectRatio="xMidYMid meet" /> : <><g filter={`url(#${id}n)`} opacity={0.35 + (0.6 * p.glow) / 100}>{tube(true)}</g>{tube(false)}</>}
    </g>
  );
}

function Art({ p, w, h, image }: { p: ArtSpec; w: number; h: number; image?: string }) {
  const id = useId();
  const src = p.image && p.image !== "session" ? p.image : p.image ? image : ARTWORKS[p.art] ?? ARTWORKS.peony;
  const face = p.frame === "none" ? 0 : p.edge === "wide" ? 5 : p.edge === "float" ? 1.4 : 2.2, mat = matOf(p);
  const z = (p.zoom ?? 100) / 100, iw = w - 2 * mat, ih = h - 2 * mat;
  return (
    <g>
      <defs>
        <clipPath id={`${id}c`}><rect x={mat} y={mat} width={iw} height={ih} /></clipPath>
        <filter id={`${id}s`} x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation={2} /></filter>
      </defs>
      <rect x={-face + 1} y={-face + 3} width={w + 2 * face} height={h + 2 * face} fill="#000" opacity={0.3} filter={`url(#${id}s)`} />
      {face > 0 && <rect x={-face} y={-face} width={w + 2 * face} height={h + 2 * face} fill={ART_FRAME_HEX[p.frame]} />}
      {p.edge === "float" && face > 0 && <rect x={-0.8} y={-0.8} width={w + 1.6} height={h + 1.6} fill="#1d1714" />}
      <rect width={w} height={h} fill="#f6f2ea" />
      {src && <image href={src} clipPath={`url(#${id}c)`} x={mat - (iw * z - iw) * (p.cx ?? 50) / 100} y={mat - (ih * z - ih) * (p.cy ?? 50) / 100} width={iw * z} height={ih * z} preserveAspectRatio="xMidYMid slice" />}
    </g>
  );
}

/** a finish as something to fill with: its photograph over its colour, 60 cm to the tile */
function finishFill(id: string, finish: Finish) {
  const src = finishPaint(finish, true).match(/url\("(.+?)"\)/)?.[1];
  return {
    fill: `url(#${id})`,
    def: (
      <pattern id={id} width={60} height={60} patternUnits="userSpaceOnUse">
        <rect width={60} height={60} fill={finishColour(finish)} />
        {src && <image href={src} width={60} height={60} preserveAspectRatio="xMidYMid slice" />}
      </pattern>
    ),
  };
}

/** a plain wood wall: slats, a pierced screen or a solid panel */
function PlainWood({ p, w, h }: { p: WoodSpec; w: number; h: number }) {
  const id = useId(), f = finishFill(`${id}f`, p.wood), pitch = (SLAT + SLAT_GAP) * 100;
  const net = p.style === "screen" ? lattice(w / 100, h / 100) : null;
  return (
    <g>
      <defs>
        {f.def}
        <pattern id={`${id}s`} width={pitch} height={10} patternUnits="userSpaceOnUse">
          <rect x={SLAT * 100} width={SLAT_GAP * 100} height={10} fill="#17110d" fillOpacity={0.85} /><rect width={0.5} height={10} fill="#fff" fillOpacity={0.22} />
        </pattern>
        <filter id={`${id}l`} x="-10%" y="-20%" width="120%" height="200%"><feGaussianBlur stdDeviation={6} /></filter>
      </defs>
      {p.led && <rect x={2} y={-5} width={w - 4} height={8} fill={LED.warm} filter={`url(#${id}l)`} />}
      {net
        ? <path fillRule="evenodd" fill={f.fill} stroke={WOOD_HEX[p.wood]} strokeWidth={0.2} d={[net.outer, ...net.holes].map((o) => line(o.map(([x, y]) => [w / 2 + x * 100, h / 2 - y * 100] as const))).join("")} />
        : <rect width={w} height={h} fill={f.fill} />}
      {p.style === "slats" && <rect width={w} height={h} fill={`url(#${id}s)`} />}
      {p.style === "panel" && <rect x={0.3} y={0.3} width={w - 0.6} height={h - 0.6} fill="none" stroke="#000" strokeOpacity={0.25} strokeWidth={0.6} />}
    </g>
  );
}

/** a wall or a piece of furniture from the composer, from the same plan as the page draws it (lib/boiserie/layout.ts) */
function MadeWood({ p, h }: { p: WoodSpec; h: number }) {
  const id = useId(), wall = madeOf(p)!;
  const plan = layout(wall), f = finishFill(`${id}f`, wall.wood), pitch = (SLAT + SLAT_GAP) * 100;
  // the plan counts from the floor up
  const box = (r: Rect) => ({ x: r.x, y: h - r.y - r.h, width: r.w, height: r.h });
  return (
    <g>
      <defs>
        {f.def}
        <pattern id={`${id}s`} width={pitch} height={10} patternUnits="userSpaceOnUse"><rect x={SLAT * 100} width={SLAT_GAP * 100} height={10} fill="#17110d" fillOpacity={0.8} /></pattern>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f1f5f6" /><stop offset="0.5" stopColor="#b9c6cb" /><stop offset="1" stopColor="#e6ecee" /></linearGradient>
        <filter id={`${id}l`} x="-10%" y="-100%" width="120%" height="300%"><feGaussianBlur stdDeviation={5} /></filter>
      </defs>
      {wall.light.includes("top") && <rect x={2} y={-4} width={plan.w - 4} height={8} fill={LED.warm} filter={`url(#${id}l)`} />}
      {plan.panel && <rect {...box(plan.panel)} fill={f.fill} />}
      {plan.panel && wall.panel === "slats" && <rect {...box(plan.panel)} fill={`url(#${id}s)`} />}
      {plan.lines.map((r, i) => <rect key={`l${i}`} {...box(r)} fill={LED.warm} />)}
      {plan.under.map((r, i) => <rect key={`u${i}`} {...box(r)} fill={LED.warm} filter={`url(#${id}l)`} />)}
      {plan.bodies.map((r, i) => <rect key={`b${i}`} {...box(r)} fill={f.fill} stroke="#000" strokeOpacity={0.3} strokeWidth={0.6} />)}
      {plan.bays.map((r, i) => {
        const b = box(r);
        return (
          <g key={`o${i}`}>
            <rect {...b} fill={r.lit ? "#a9713a" : "#1b120c"} fillOpacity={r.lit ? 0.75 : 0.6} />
            {Array.from({ length: r.shelves }, (_, k) => <rect key={k} x={b.x} y={b.y + ((k + 1) * b.height) / (r.shelves + 1) - 1} width={b.width} height={2} fill={f.fill} />)}
            {r.rail && <line x1={b.x + 2} x2={b.x + b.width - 2} y1={b.y + 8} y2={b.y + 8} stroke="#cfc4b4" strokeWidth={1.2} />}
          </g>
        );
      })}
      {plan.boards.map((r, i) => <rect key={`s${i}`} {...box(r)} fill={f.fill} stroke="#000" strokeOpacity={0.25} strokeWidth={0.4} />)}
      {plan.fronts.map((r) => (
        <rect key={r.id} {...box(r)} fill={r.kind === "mirrored" ? `url(#${id}m)` : r.kind === "glass" ? "#cfd6d6" : f.fill} fillOpacity={r.kind === "glass" ? 0.55 : 1} stroke="#000" strokeOpacity={0.45} strokeWidth={0.7} />
      ))}
    </g>
  );
}

/** the wallpaper over a wall of w by h: the same motifs as the 3D view (PieceModel.tsx), a metre to the tile */
function Paper({ p, w, h, image }: { p: PaperSpec; w: number; h: number; image?: string }) {
  const id = useId(), c = PAPER_HEX[p.color], pale = "#f6efe4";
  const own = p.image && p.image !== "session" ? p.image : image;
  if (p.pattern === "custom" || p.image) return own ? <image href={own} width={w} height={h} preserveAspectRatio="xMidYMid slice" /> : <rect width={w} height={h} fill={c} />;
  const leaf = (x: number, y: number, a: number) => (
    <g key={`${x}`} transform={`translate(${x} ${y}) rotate(${a})`}>
      <path d="M0 0V-150" stroke={c} strokeWidth={6} />
      {Array.from({ length: 8 }, (_, i) => [-1, 1].map((s) => <ellipse key={`${i}${s}`} cx={s * 30} cy={-(i + 1) * 16} rx={34} ry={8} transform={`rotate(${s * 28} ${s * 30} ${-(i + 1) * 16})`} fill={c} />))}
    </g>
  );
  const star = (x: number, y: number) => <path key={`${x}-${y}`} fill={pale} d={line(Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8, r = i % 2 ? 58 : 92; return [x + r * Math.cos(a), y + r * Math.sin(a)] as const; }))} />;
  const solid = p.pattern === "plain" || p.pattern === "zellige";
  return (
    <g>
      <defs>
        <pattern id={`${id}p`} width={512} height={512} patternUnits="userSpaceOnUse" patternTransform={`scale(${p.pattern === "zellige" ? 60 / 512 : 100 / 512})`}>
          <rect width={512} height={512} fill={solid ? c : pale} />
          {p.pattern === "arches" && [[64, 40], [320, 40], [192, 296], [448, 296], [-64, 296]].map(([x, y]) => <path key={`${x}-${y}`} fill={c} d={`M${x} ${y + 200}V${y + 64}A64 64 0 0 1 ${x + 128} ${y + 64}V${y + 200}Z`} />)}
          {p.pattern === "zellige" && [star(128, 128), star(384, 384), star(384, 128), star(128, 384)]}
          {p.pattern === "stripes" && [0, 128, 256, 384].map((x) => <rect key={x} x={x} width={52} height={512} fill={c} />)}
          {p.pattern === "palms" && [leaf(130, 170, -23), leaf(380, 430, 29), leaf(381, 60, 149), leaf(120, 330, 115)]}
        </pattern>
      </defs>
      <rect width={w} height={h} fill={`url(#${id}p)`} />
    </g>
  );
}

/** any other piece in a box of w by h cm; `image`: the client's own picture when it is only in this browser */
export function DrawnPiece({ piece, w, h, image }: { piece: PieceSpec; w: number; h: number; image?: string }) {
  switch (piece.kind) {
    case "neon": return <Neon p={piece} w={w} h={h} />;
    case "art": return <Art p={piece} w={w} h={h} image={image} />;
    case "wood": return madeOf(piece) ? <MadeWood p={piece} h={h} /> : <PlainWood p={piece} w={w} h={h} />;
    case "wallpaper": return <Paper p={piece} w={w} h={h} image={image} />;
  }
}
