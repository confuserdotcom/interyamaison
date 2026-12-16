import { describe, expect, it } from "vitest";
import { ASIDE_GAP, aside } from "./wallAside";

const rail = { at: [2.05, -2.05], half: 0.75 };
const shelf = { at: [-1.1, -1.5, -2.3, 1.2], half: 0.5 };

describe("aside: furniture on the mirror wall makes room for the mirrors (CON-201)", () => {
  it("one mirror in the middle: every piece takes its first place", () => {
    expect(aside([rail, shelf], [{ x: 0, half: 0.4 }], 6)).toEqual([2.05, -1.1]);
  });

  it("a piece moves to its next place when a mirror needs the first one", () => {
    // a mirror at 1.2: the rail no longer fits at 2.05 (1.3 to 2.8 meets 0.8 to 1.6), it goes left
    const [r, s] = aside([rail, shelf], [{ x: 1.2, half: 0.4 }], 6);
    expect(r).toBe(-2.05);
    // the shelf's first places now meet the rail; 1.2 is the mirror's: it hides
    expect(s).toBeNull();
  });

  it("three mirrors: what has no room hides, what still fits stays", () => {
    const three = [-1, 0, 1].map((x) => ({ x, half: 0.4 }));
    expect(aside([rail, shelf], three, 6)).toEqual([null, -2.3]);
  });

  it("keeps the gap from each mirror, and from the pieces placed before it", () => {
    const [r, s] = aside([rail, { at: [1.1, 0.85], half: 0.3 }], [{ x: 0, half: 0.4 }], 6);
    expect(r).toBe(2.05);
    // at 1.1 it would come within the gap of the rail (from 1.3): it takes 0.85, clear of both
    expect(s).toBe(0.85);
    expect(aside([{ at: [0.75], half: 0.3 }], [{ x: 0, half: 0.4 }], 6)).toEqual([null]);
    expect(aside([{ at: [0.4 + ASIDE_GAP + 0.3], half: 0.3 }], [{ x: 0, half: 0.4 }], 6)).toEqual([0.8]);
  });

  it("never puts a piece through a side wall", () => {
    expect(aside([rail], [], 3)).toEqual([null]);
    expect(aside([{ at: [1.2, 0.5], half: 0.4 }], [], 3)).toEqual([0.5]);
  });

  it("no pieces, or no mirrors, is fine", () => {
    expect(aside([], [{ x: 0, half: 1 }], 6)).toEqual([]);
    expect(aside([shelf], [], 6)).toEqual([-1.1]);
  });
});
