import { describe, expect, it } from "vitest";
import { budgetBounds, keeps, keptBySearch, shownBy, withFilter } from "./catalogFilter";

const p = (rooms: string[], min: number) => ({ rooms, min });

describe("catalogue filters", () => {
  it("keeps everything with no filter", () => {
    expect(keeps(p([], 390), {})).toBe(true);
  });

  it("keeps a piece made for the room asked", () => {
    expect(keeps(p(["salon", "entree"], 1490), { room: "salon" })).toBe(true);
    expect(keeps(p(["chambre"], 1490), { room: "salon" })).toBe(false);
  });

  it("a budget keeps its lower bound and leaves out its upper one, as the server did", () => {
    expect(budgetBounds("1000-2000")).toEqual([1000, 2000]);
    expect(budgetBounds("2000-")).toEqual([2000, null]);
    expect(budgetBounds("0-1000")).toEqual([0, 1000]);
    expect(keeps(p([], 1000), { budget: "1000-2000" })).toBe(true);
    expect(keeps(p([], 2000), { budget: "1000-2000" })).toBe(false);
    expect(keeps(p([], 999), { budget: "0-1000" })).toBe(true);
    expect(keeps(p([], 5000), { budget: "2000-" })).toBe(true);
  });

  it("room and budget together", () => {
    expect(keeps(p(["salon"], 1490), { room: "salon", budget: "1000-2000" })).toBe(true);
    expect(keeps(p(["salon"], 2490), { room: "salon", budget: "1000-2000" })).toBe(false);
  });

  it("a nonsense budget filters nothing out", () => {
    expect(keeps(p([], 1490), { budget: "abc" })).toBe(true);
  });

  it("writes the address with one filter changed, the other kept", () => {
    expect(withFilter({ room: "salon" }, { budget: "0-1000" })).toBe("?room=salon&budget=0-1000");
    expect(withFilter({ room: "salon", budget: "0-1000" }, { room: undefined })).toBe("?budget=0-1000");
    expect(withFilter({}, {})).toBe("");
  });
});

describe("the filter the cached page runs before its first frame", () => {
  const items = [
    { rooms: ["salon", "entree"], min: 1490, tones: ["laiton"] }, { rooms: ["chambre"], min: 890, tones: ["noir", "laiton"] }, { rooms: ["salon"], min: 2490, tones: [] },
    { rooms: [], min: 1000 }, { rooms: ["sdb", "salon"], min: 1999, tones: ["noir"] }, { rooms: ["bureau"], min: 2000, tones: ["noir"] }, { rooms: ["salon"], min: 0, tones: ["noir"] },
  ];
  const short = items.map((p) => ({ r: p.rooms, m: p.min, t: p.tones }));

  it("asks for nothing without a filter", () => {
    expect(keptBySearch("", short)).toBeNull();
    expect(keptBySearch("?utm_source=x", short)).toBeNull();
  });

  it("keeps exactly what the page keeps once its script runs", () => {
    for (const room of [undefined, "salon", "chambre", "nowhere"]) {
      for (const budget of [undefined, "0-1000", "1000-2000", "2000-", "abc"]) for (const tone of [undefined, "noir", "rien"]) for (const sort of [undefined, "low", "high", "abc"]) {
        const f = { room, budget, tone, sort }, search = withFilter(f, {});
        expect(keptBySearch(search, short) ?? items.map((_, i) => i), search).toEqual(shownBy(items, f));
      }
    }
  });

  it("sorts by price, a piece on quote last either way", () => {
    expect(shownBy(items, { sort: "low" })).toEqual([1, 3, 0, 4, 5, 2, 6]);
    expect(shownBy(items, { sort: "high" })).toEqual([2, 5, 4, 0, 3, 1, 6]);
  });

  it("is self-contained, so it can be written into the page as a script", () => {
    const run = new Function(`return (${keptBySearch.toString()})`)() as typeof keptBySearch;
    expect(run("?room=salon&budget=1000-2000", short)).toEqual([0, 4]);
  });
});
