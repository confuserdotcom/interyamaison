/**
 * The home page's way into the 3D studio (CON-454, components/home/StudioDoor.tsx): the studio's own page in a
 * frame of the same site. On the page a film of the room plays; the studio itself draws nothing until the visitor
 * comes in. Until then it counts no visit and keeps no design; entered, it is the studio like any other.
 */
export const DOOR = "interya-door";
/** the event that asks the studio behind the door for a kind of piece */
export const DOOR_KIND = "interya-door-kind";
/** shut: out of sight, still. posed: standing where the film is (`data-at`, 0 to 1 of its loop). open: the studio, whole */
export type Door = "shut" | "posed" | "open";
/** the film's camera: how far it turns either way, in radians, and how much further back it stands (scripts/studio/door-film.mjs) */
export const FILM = { angle: 0.3, back: 0.18, seconds: 16 };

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
