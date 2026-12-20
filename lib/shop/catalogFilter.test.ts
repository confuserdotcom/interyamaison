import { describe, expect, it } from "vitest";
import { budgetBounds, keeps, keptBySearch, withFilter } from "./catalogFilter";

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
    { rooms: ["salon", "entree"], min: 1490 }, { rooms: ["chambre"], min: 890 }, { rooms: ["salon"], min: 2490 },
    { rooms: [], min: 1000 }, { rooms: ["sdb", "salon"], min: 1999 }, { rooms: ["bureau"], min: 2000 },
  ];
  const short = items.map((p) => ({ r: p.rooms, m: p.min }));

  it("asks for nothing without a filter", () => {
    expect(keptBySearch("", short)).toBeNull();
    expect(keptBySearch("?utm_source=x", short)).toBeNull();
  });

  it("keeps exactly what the page keeps once its script runs", () => {
    for (const room of [undefined, "salon", "chambre", "nowhere"]) {
      for (const budget of [undefined, "0-1000", "1000-2000", "2000-", "abc"]) {
        const search = withFilter({ room, budget }, {});
        const want = items.map((p, i) => (keeps(p, { room, budget }) ? i : -1)).filter((i) => i >= 0);
        expect(keptBySearch(search, short) ?? items.map((_, i) => i), search).toEqual(want);
      }
    }
  });

  it("is self-contained, so it can be written into the page as a script", () => {
    const run = new Function(`return (${keptBySearch.toString()})`)() as typeof keptBySearch;
    expect(run("?room=salon&budget=1000-2000", short)).toEqual([0, 4]);
  });
});
