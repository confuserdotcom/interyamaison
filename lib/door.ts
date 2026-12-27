/**
 * The home page's way into the 3D studio (CON-454, components/home/StudioDoor.tsx): the studio's own page in a
 * frame of the same site. On the page a film of the room plays; the studio itself draws nothing until the visitor
 * comes in. Until then it counts no visit and keeps no design; entered, it is the studio like any other.
 */
export const DOOR = "interya-door";
/** the event that asks the studio behind the door for a kind of piece */
export const DOOR_KIND = "interya-door-kind";
/** shut: out of sight, still. posed: standing where the film is (`data-at`, 0 to 1 of its loop). open: editing. parked: the same view, framed by the homepage without editing controls */
export type Door = "shut" | "posed" | "open" | "parked";
/** one turn of the film, in seconds (scripts/studio/door-film.mjs) */
export const FILM = { seconds: 20 };
type P3 = [number, number, number];
/** where the film's loop starts on its circle: the sofa side of the room in full, the film's first picture */
const START = -0.8;
/** where on the loop (0 to 1) the camera stands at the back of the room, facing the wall with the piece */
export const FACING = (Math.PI - START) / (Math.PI * 2);
/**
 * The film's camera, a small drone: once round the room (5.4 m deep) just inside its walls, rising and sinking a
 * little, looking across to the far side. It lingers on the furniture and on the wall with the piece, and passes
 * the bare side walls quickly; it looks up to the piece and down to the furniture. In metres,
 * in the studio's own space: the piece's wall is at z = 0.
 */
export function filmPose(at: number): { position: P3; target: P3 } {
  const even = START + at * Math.PI * 2, a = even - 0.28 * Math.sin(even * 2);
  const x = 2 * Math.sin(a), z = -2.05 * Math.cos(a);
  return {
    position: [0.05 + x, 1.72 + 0.16 * Math.sin(a * 2 + 0.6), 2.72 + z],
    target: [0.15 - x * 0.35, 1.06 - 0.24 * Math.cos(a), 2.72 - z * 0.45],
  };
}

export const inDoor = () => typeof window !== "undefined" && window.name === DOOR && window.self !== window.top;
export const doorState = (): Door | null => (inDoor() ? ((document.documentElement.dataset.door as Door | undefined) ?? "shut") : null);
/** the visitor has not come in: nothing here is theirs yet */
export const doorShut = () => { const d = doorState(); return d !== null && d !== "open"; };
/** where the film is in its loop */
export const doorAt = () => Number(document.documentElement.dataset.at) || 0;

/** hears the door open and close; for useSyncExternalStore */
export const onDoor = (cb: () => void) => {
  if (!inDoor()) return () => {};
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-door", "data-at"] });
  return () => mo.disconnect();
};

/** leaves for another page: from the door, the whole tab goes, not the frame */
export const leaveTo = (url: string) => ((inDoor() ? window.top : null) ?? window).location.assign(url);
