import { describe, expect, it } from "vitest";
import { clickRow, keepShown, selectedText } from "./selection";

const order = ["a", "b", "c", "d", "e"];
const none = { ids: new Set<string>(), anchor: null };

describe("clickRow", () => {
  it("ticks a row and makes it the anchor", () => {
    const s = clickRow(none, "b", order, false);
    expect([...s.ids]).toEqual(["b"]);
    expect(s.anchor).toBe("b");
  });

  it("unticks a ticked row", () => {
    const s = clickRow({ ids: new Set(["b", "c"]), anchor: "b" }, "b", order, false);
    expect([...s.ids]).toEqual(["c"]);
  });

  it("with Shift, ticks every row from the anchor to the row, either way", () => {
    expect([...clickRow({ ids: new Set(["b"]), anchor: "b" }, "d", order, true).ids].sort()).toEqual(["b", "c", "d"]);
    expect([...clickRow({ ids: new Set(["d"]), anchor: "d" }, "a", order, true).ids].sort()).toEqual(["a", "b", "c", "d"]);
  });

  it("with Shift, keeps rows ticked outside the range", () => {
    expect([...clickRow({ ids: new Set(["a", "d"]), anchor: "d" }, "e", order, true).ids].sort()).toEqual(["a", "d", "e"]);
  });

  it("with Shift and no anchor on screen, ticks only the row", () => {
    expect([...clickRow({ ids: new Set(), anchor: "z" }, "c", order, true).ids]).toEqual(["c"]);
  });
});

describe("keepShown", () => {
  it("drops rows a filter has hidden, keeps the same object when nothing went", () => {
    const s = { ids: new Set(["a", "x"]), anchor: "x" };
    const k = keepShown(s, order);
    expect([...k.ids]).toEqual(["a"]);
    expect(k.anchor).toBeNull();
    const same = { ids: new Set(["a"]), anchor: "a" };
    expect(keepShown(same, order)).toBe(same);
  });
});

describe("selectedText", () => {
  it("says how many, in fr and en", () => {
    expect(selectedText(1, "fr")).toBe("1 sélectionné");
    expect(selectedText(3, "fr")).toBe("3 sélectionnés");
    expect(selectedText(1, "en")).toBe("1 selected");
    expect(selectedText(3, "en")).toBe("3 selected");
  });
});
