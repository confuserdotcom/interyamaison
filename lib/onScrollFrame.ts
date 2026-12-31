/**
 * One scroll listener for the page's own chrome (the header, the back-to-top capsule, the page
 * fade). Each used to listen, ask for a frame and read the page's position for itself; and one
 * changed the page before the next one measured it, so the browser laid the page out again for
 * every reader. Here the position is read once a frame, everyone measures, then everyone writes.
 */
type Write = () => void;
type Look = (y: number) => Write | void;

const looks = new Set<Look>();
let raf = 0;

const frame = () => {
  raf = 0;
  const y = window.scrollY, writes: Write[] = [];
  for (const look of looks) { const write = look(y); if (write) writes.push(write); }
  for (const write of writes) write();
};
const ask = () => { raf ||= requestAnimationFrame(frame); };

/** `look` runs on the next frame, then once per frame that scrolls: it measures, and returns what it wants to change */
export function onScrollFrame(look: Look): () => void {
  if (!looks.size) addEventListener("scroll", ask, { passive: true });
  looks.add(look);
  ask();
  return () => {
    looks.delete(look);
    if (looks.size) return;
    removeEventListener("scroll", ask);
    cancelAnimationFrame(raf);
    raf = 0;
  };
}
/** something other than a scroll moved things: look again on the next frame */
export const lookAgain = ask;
