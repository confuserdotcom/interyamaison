import type React from "react";
import { type StudioShapeId, outline } from "@/lib/mirror";
import type { LedId } from "@/lib/mirror";
import type { Kind } from "./studioCopy";

/**
 * The studio's small line pictures (CON-323): one per step of the menu and one per control over the
 * view. Each is decorative, as the word next to it names it; they draw in the text's colour.
 */
const Icon = ({ d, children }: { d?: string; children?: React.ReactNode }) => (
  <svg className="s-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {d && <path d={d} />}
    {children}
  </svg>
);

/** step 1, the model: a mirror with an arched top in its frame */
export const ModelIcon = () => <Icon d="M6 21V10a6 6 0 0 1 12 0v11ZM9 21v-10a3 3 0 0 1 6 0v10" />;
/** step 2, the position: a piece with arrows that move it */
export const PositionIcon = () => (
  <Icon d="M12 3v5M12 16v5M3 12h5M16 12h5M10 5l2-2 2 2M10 19l2 2 2-2M5 10l-2 2 2 2M19 10l2 2-2 2">
    <rect x="9.5" y="9.5" width="5" height="5" rx="0.5" />
  </Icon>
);
/** step 3, the wall: courses of bricks */
export const WallIcon = () => <Icon d="M3 5h18v14H3ZM3 9.7h18M3 14.3h18M9 5v4.7M15 5v4.7M6 9.7v4.6M12 9.7v4.6M18 9.7v4.6M9 14.3V19M15 14.3V19" />;
/** step 4, the view: an eye */
export const ViewIcon = () => (
  <Icon d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z">
    <circle cx="12" cy="12" r="3" />
  </Icon>
);
/** the time of day: a sun */
export const LightIcon = () => (
  <Icon d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4">
    <circle cx="12" cy="12" r="4" />
  </Icon>
);
/** the measurements: a ruler */
export const DimsIcon = () => <Icon d="m3 16 13-13 5 5L8 21ZM7 12l2 2M10 9l2 2M13 6l2 2" />;
/** the people in front of the piece: a figure */
export const PeopleIcon = () => (
  <Icon d="M5.5 21v-2a6.5 6.5 0 0 1 13 0v2">
    <circle cx="12" cy="7.5" r="3.5" />
  </Icon>
);

/** the kinds of piece, on their tiles */
export function KindIcon({ kind }: { kind: Kind }) {
  switch (kind) {
    case "mirror": return <Icon d="M6 21V10a6 6 0 0 1 12 0v11ZM9.5 14l4-4M10.5 17l4-4" />;
    case "neon": return <Icon d="M3 15c2.5 0 3-8 5.5-8S9 17 11.5 17 14 8 16 8s1 6 5 6" />;
    case "art": return <Icon d="M4 4h16v16H4ZM7 7h10v10H7ZM7 15l3.2-3.5 2.3 2.3 1.5-1.3 3 2.5" />;
    case "wood": return <Icon d="M4 3v18M8 3v18M12 3v18M16 3v18M20 3v18" />;
    case "wallpaper": return <Icon d="M5 4h11v17H5ZM16 4a2.5 2.5 0 0 1 3 2.5V17h-3M8 11a2.5 2.5 0 0 1 5 0v3H8Z" />;
  }
}

const SIZE: Partial<Record<StudioShapeId, [number, number]>> = { round: [100, 100], sun: [104, 104], cloud: [112, 76], organic: [88, 104], rect: [78, 112], halfmoon: [62, 116], capsule: [58, 116], drop: [74, 108], oval: [78, 112], wavy: [76, 116], arch: [72, 112] };
const drawn = new Map<StudioShapeId, string>();
/** a mirror's outline, drawn once from the same shape the 3D view cuts */
function shapePath(id: StudioShapeId) {
  let d = drawn.get(id);
  if (!d) {
    const [w, h] = SIZE[id] ?? [80, 110];
    // snapped to a micron first: the server and the browser can differ in a sine's last bit
    const at = (v: number) => (Math.round(v * 1e6) / 1e6).toFixed(1);
    d = outline(id, w, h, 64).map(([x, y], i) => `${i ? "L" : "M"}${at(20 + x * 28)} ${at(20 - y * 28)}`).join("") + "Z";
    drawn.set(id, d);
  }
  return d;
}
export const ShapeGlyph = ({ id }: { id: StudioShapeId }) => (
  <svg className="tile-pic" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
    {id === "custom" ? <path d="M11 29l1.5-6L25 10.5a2.5 2.5 0 0 1 4.5 4.5L17 27.5ZM23 12.5l4.5 4.5" /> : <path d={shapePath(id)} />}
  </svg>
);

/** where a mirror's light sits: behind it, in its face, or in bulbs round it */
export const LedGlyph = ({ id }: { id: LedId }) => (
  <svg className="tile-pic" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
    {id === "back" && <circle cx="20" cy="20" r="14.5" className="lit lit--halo" />}
    <circle cx="20" cy="20" r="11.5" />
    {id === "front" && <circle cx="20" cy="20" r="8" className="lit" />}
    {id === "bulbs" && [0, 1, 2, 3, 4, 5, 6, 7].map((i) => <circle key={i} cx={[20, 28.1, 31.5, 28.1, 20, 11.9, 8.5, 11.9][i]} cy={[8.5, 11.9, 20, 28.1, 31.5, 28.1, 20, 11.9][i]} r="1.6" className="lit lit--bulb" />)}
  </svg>
);

/** how a picture's frame is built */
export const EdgeGlyph = ({ id }: { id: "thin" | "wide" | "float" }) => (
  <svg className="tile-pic" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
    <path d="M8 6h24v28H8Z" />
    {id === "thin" && <path d="M10.5 8.5h19v23h-19Z" />}
    {id === "wide" && <path d="M14 12h12v16H14ZM8 6l6 6M32 6l-6 6M32 34l-6-6M8 34l6-6" />}
    {id === "float" && <><path d="M10 8h20v24H10Z" /><path d="M13.5 11.5h13v17h-13Z" className="full" /></>}
  </svg>
);
