import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lookAgain, onScrollFrame } from "./onScrollFrame";

describe("onScrollFrame", () => {
  let frames: FrameRequestCallback[] = [], reads = 0;
  const on = new Map<string, () => void>();
  const run = () => { const f = frames; frames = []; for (const cb of f) cb(0); };
  beforeEach(() => {
    frames = []; reads = 0; on.clear();
    vi.stubGlobal("window", { get scrollY() { reads++; return 40; } });
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => { frames = []; });
    vi.stubGlobal("addEventListener", (type: string, cb: () => void) => on.set(type, cb));
    vi.stubGlobal("removeEventListener", (type: string) => on.delete(type));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("reads the position once a frame, and everyone measures before anyone writes", () => {
    const said: string[] = [];
    const offs = ["a", "b"].map((n) => onScrollFrame((y) => { said.push(`${n} looks ${y}`); return () => said.push(`${n} writes`); }));
    run();
    expect(said).toEqual(["a looks 40", "b looks 40", "a writes", "b writes"]);
    expect(reads).toBe(1);
    on.get("scroll")!(); on.get("scroll")!(); lookAgain();
    expect(frames).toHaveLength(1);
    offs.forEach((off) => off());
    expect(on.size).toBe(0);
    expect(frames).toHaveLength(0);
  });
});
