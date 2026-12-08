// The studio's numbers from real devices (CON-9): collected while the studio is open, sent as one
// "studio_perf" event (lib/analytics/studioPerf.ts) when the visitor leaves it: the tab is hidden
// or closed, or they go to another page of the site. Nothing is sent per frame. Without a
// PostHog key (local, previews without one) capture() does nothing, and the numbers are logged
// to the console in development instead, so they can be checked by hand.
import { capture } from "@/lib/analytics/send";
import { type FlatReason, frameMeter, studioPerfEvent } from "@/lib/analytics/studioPerf";

type State = {
  origin: number; nav: "load" | "app";
  readyMs: number | null; setMs: number | null;
  startTier: number | null; tier: number | null;
  flat: FlatReason | null; meter: ReturnType<typeof frameMeter>;
  open: boolean; sent: boolean;
};
const fresh = (): State => ({ origin: 0, nav: "load", readyMs: null, setMs: null, startTier: null, tier: null, flat: null, meter: frameMeter(), open: false, sent: false });
let st = fresh();

function send() {
  // nothing to say yet (the view never started), or already said for this visit
  if (!st.open || st.sent || (st.readyMs === null && st.flat === null)) return;
  st.sent = true;
  const e = studioPerfEvent({ ...st.meter.result(), readyMs: st.readyMs, setMs: st.setMs, startTier: st.startTier, tier: st.tier, flat: st.flat });
  e.props.nav = st.nav;
  if (process.env.NODE_ENV === "development") console.info("[studio_perf]", e.props);
  // what was sent, for the browser test (scripts/e2e/studio-perf.mjs); read-only, nothing else uses it
  (window as unknown as { __studioPerf?: object }).__studioPerf = e.props;
  capture(e);
}
const onHide = () => { if (document.visibilityState === "hidden") send(); };

export const fieldStats = {
  /**
   * The studio opened. Timings count from the page starting to load when the studio is the page
   * the visitor landed on, else from now (they came from another page of the site).
   */
  open() {
    st = fresh();
    st.open = true;
    const landed = performance.getEntriesByType("navigation")[0]?.name;
    let same = false;
    try { same = !!landed && new URL(landed).pathname === location.pathname; } catch { /* keep "app" */ }
    if (!same) { st.nav = "app"; st.origin = performance.now(); }
    document.addEventListener("visibilitychange", onHide);
    addEventListener("pagehide", send);
  },
  /** the studio closed (another page of the site): say what was measured, then stop */
  close() {
    send();
    document.removeEventListener("visibilitychange", onHide);
    removeEventListener("pagehide", send);
    st = fresh();
  },
  /** the quality step the device started on (once), then each step the frame-rate monitor takes */
  tier(t: number, start = false) {
    if (start) st.startTier ??= t;
    if (st.startTier !== null) st.tier = t;
  },
  /** a frame was drawn, dt ms after the one before */
  frame(dt: number) {
    if (st.sent) return;
    if (st.readyMs === null) {
      st.readyMs = performance.now() - st.origin;
      performance.mark?.("studio:first-frame");
      return; // the first frame's gap is the page loading, not drawing
    }
    st.meter.add(dt);
  },
  /** the real furniture set is on screen */
  set() {
    if (st.setMs !== null || st.readyMs === null) return;
    st.setMs = performance.now() - st.origin;
    performance.mark?.("studio:room-set");
  },
  /** the flat drawing replaced the 3D view */
  flat(reason: FlatReason) { st.flat ??= reason; },
};
