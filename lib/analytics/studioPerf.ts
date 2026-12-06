// How the 3D studio runs on real devices (CON-9), worked out without a browser so it can be
// tested. One event per visit, "studio_perf", through the same PostHog sender as the rest of
// the site (send.ts): no cookie, no stored id, no address, no device name. Only timings, the
// quality step (0–2, lib/quality.ts) and whether the flat drawing replaced the 3D view.
import type { Event } from "./events";

/** a frame longer than this is one a person sees stutter (under 20 frames a second) */
const SLOW_MS = 50;
/**
 * The studio draws only when something changes (frameloop "demand"), so the gap between two
 * frames is often a still room, not a slow frame. Gaps longer than this end a run of drawing
 * and are left out of the frame rate.
 */
const PAUSE_MS = 250;

export type FrameStats = { frames: number; fps: number | null; slow: number | null };

/** frame rate while the view is being drawn (turning, dragging, a room loading) */
export function frameMeter() {
  let frames = 0, time = 0, slow = 0;
  return {
    /** the time since the previous frame, in ms */
    add(dt: number) {
      if (!(dt > 0) || dt > PAUSE_MS) return;
      frames++;
      time += dt;
      if (dt > SLOW_MS) slow++;
    },
    result(): FrameStats {
      if (!frames) return { frames: 0, fps: null, slow: null };
      return { frames, fps: (frames * 1000) / time, slow: slow / frames };
    },
  };
}

/**
 * Why the flat drawing replaced the 3D view: the device has no WebGL, the graphics context was
 * lost (memory pressure, a driver reset), or the 3D view failed for another reason (a bug).
 */
export type FlatReason = "no_webgl" | "context_lost" | "scene_error";

export type StudioPerf = {
  /** ms from the page starting to load to the first frame of the 3D view */
  readyMs: number | null;
  /** ms to the real furniture set showing (null if it never did, or the room has none) */
  setMs: number | null;
  /** the quality step the device started on, and the one it ended on */
  startTier: number | null;
  tier: number | null;
  fps: number | null;
  slow: number | null;
  frames: number;
  flat: FlatReason | null;
};

// beyond these a number is a tab left open, a clock that moved, or a bug: better unsent
const inRange = (n: number | null, max: number): n is number => n !== null && Number.isFinite(n) && n >= 0 && n <= max;
const isTier = (n: number | null): n is number => n === 0 || n === 1 || n === 2;

export function studioPerfEvent(p: StudioPerf): Event {
  const props: Event["props"] = {};
  if (inRange(p.readyMs, 120_000)) props.ready_ms = Math.round(p.readyMs);
  if (inRange(p.setMs, 300_000)) props.set_ms = Math.round(p.setMs);
  if (isTier(p.startTier)) props.start_tier = p.startTier;
  if (isTier(p.tier)) props.tier = p.tier;
  if (inRange(p.fps, 240)) props.fps = Math.round(p.fps * 10) / 10;
  if (inRange(p.slow, 1)) props.slow = Math.round(p.slow * 100) / 100;
  props.frames = Math.max(0, Math.round(p.frames));
  props.flat = p.flat !== null;
  if (p.flat) props.flat_reason = p.flat;
  return { name: "studio_perf", props };
}
