/**
 * The home page's live window onto the 3D studio (CON-454, components/home/StudioDoor.tsx): the studio's own
 * page in a frame of the same site. Shut, it is a picture that moves: it counts no visit and keeps no design.
 * Entered, the frame fills the screen and is the studio like any other.
 */
export const DOOR = "interya-door";
/** the event that asks the studio in the window for a kind of piece */
export const DOOR_KIND = "interya-door-kind";
/** away: off screen, still. shut: on screen, the view drifts. opening: on its way to the full screen. open: the studio, whole */
export type Door = "away" | "shut" | "opening" | "open";

export const inDoor = () => typeof window !== "undefined" && window.name === DOOR && window.self !== window.top;
export const doorState = (): Door | null => (inDoor() ? ((document.documentElement.dataset.door as Door | undefined) ?? "away") : null);
/** the visitor has not come in: nothing here is theirs yet */
export const doorShut = () => { const d = doorState(); return d !== null && d !== "open"; };

/** hears the door open and close; for useSyncExternalStore */
export const onDoor = (cb: () => void) => {
  if (!inDoor()) return () => {};
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-door"] });
  return () => mo.disconnect();
};

/** leaves for another page: from the window, the whole tab goes, not the frame */
export const leaveTo = (url: string) => ((inDoor() ? window.top : null) ?? window).location.assign(url);
