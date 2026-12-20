import { describe, expect, it } from "vitest";
import { budgetBounds, keeps, withFilter } from "./catalogFilter";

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
