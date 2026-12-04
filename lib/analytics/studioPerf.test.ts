import { describe, expect, it } from "vitest";
import { frameMeter, studioPerfEvent } from "./studioPerf";

describe("frameMeter", () => {
  it("averages only frames drawn back to back, not the pauses of a still room", () => {
    const m = frameMeter();
    for (let i = 0; i < 60; i++) m.add(1000 / 60);
    m.add(4000); // the room sat still for 4 s: not a slow frame
    for (let i = 0; i < 30; i++) m.add(1000 / 30);
    const r = m.result();
    expect(r.frames).toBe(90);
    expect(r.fps).toBeCloseTo(90 / (1 + 1), 0); // 90 frames in 2 s of drawing
    expect(r.slow).toBe(0);
  });
  it("counts frames over 50 ms as slow, as a share", () => {
    const m = frameMeter();
    for (let i = 0; i < 8; i++) m.add(16);
    m.add(80); m.add(120);
    expect(m.result().slow).toBe(0.2);
  });
  it("has nothing to say before any frame", () => {
    expect(frameMeter().result()).toEqual({ frames: 0, fps: null, slow: null });
  });
});

describe("studioPerfEvent", () => {
  it("rounds and bounds every number, and sends no address or device name", () => {
    const e = studioPerfEvent({ readyMs: 1834.6, setMs: 4210.2, startTier: 1, tier: 2, fps: 47.36, slow: 0.0412, frames: 512, flat: null });
    expect(e).toEqual({
      name: "studio_perf",
      props: { ready_ms: 1835, set_ms: 4210, start_tier: 1, tier: 2, fps: 47.4, slow: 0.04, frames: 512, flat: false },
    });
  });
  it("says why it fell back to the flat view", () => {
    const e = studioPerfEvent({ readyMs: null, setMs: null, startTier: null, tier: null, fps: null, slow: null, frames: 0, flat: "no_webgl" });
    expect(e.props).toEqual({ frames: 0, flat: true, flat_reason: "no_webgl" });
  });
  it("drops numbers that cannot be true (a tab left open for hours, a clock gone back)", () => {
    const e = studioPerfEvent({ readyMs: -5, setMs: 9e9, startTier: 7, tier: 1, fps: 900, slow: 2, frames: 10, flat: null });
    expect(e.props).toEqual({ tier: 1, frames: 10, flat: false });
  });
});
