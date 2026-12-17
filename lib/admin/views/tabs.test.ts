import { describe, expect, test } from "vitest";
import { z } from "zod";
import { defineView, parseView, type ViewQuery } from "./query";
import { countTabs, savedTabs } from "./tabs";

const STAGES = ["open", "ready", "done"] as const;
const spec = defineView({ layouts: ["list"], filters: { stage: z.enum(STAGES), city: z.string() }, sorts: ["name"], groups: ["stage"], defaults: { view: "list", sort: "name", group: "stage" } });
const ROWS = [
  { name: "Salma", stage: "open", city: "oujda" }, { name: "Salim", stage: "open", city: "berkane" },
  { name: "Karim", stage: "ready", city: "oujda" }, { name: "Nadia", stage: "done", city: "oujda" },
];
const count = (q: ViewQuery) => ROWS.filter((r) => r.name.toLowerCase().includes(q.q) && Object.entries(q.f).every(([k, v]) => v.includes(r[k as "stage" | "city"]))).length;
const at = (qs: string) => parseView(spec, new URLSearchParams(qs));

describe("the tabs' counts", () => {
  test("each tab counts what it would show, whichever tab is open", () => {
    const plain = { field: "stage", all: 4, by: { open: 2, ready: 1, done: 1 } };
    expect(countTabs(at(""), "stage", STAGES, count)).toEqual(plain);
    expect(countTabs(at("f=stage:ready"), "stage", STAGES, count)).toEqual(plain);
  });

  test("the search and the other filters count too", () => {
    expect(countTabs(at("q=sal"), "stage", STAGES, count)).toEqual({ field: "stage", all: 2, by: { open: 2, ready: 0, done: 0 } });
    expect(countTabs(at("f=city:oujda,stage:open"), "stage", STAGES, count)).toEqual({ field: "stage", all: 3, by: { open: 1, ready: 1, done: 1 } });
  });

  test("a saved view counts its own rows, and knows when it is the one on screen", () => {
    const saved = [{ id: "a", name: "Oujda", query: { f: { city: ["oujda"] } } }, { id: "b", name: "Vieille vue", query: { f: { gone: ["x"] } } }];
    const [oujda, old] = savedTabs(saved, spec, "/admin/x", new URLSearchParams("f=city:oujda"), count);
    expect(oujda).toMatchObject({ name: "Oujda", here: true, count: 3 });
    expect(at(oujda.href.split("?")[1]).f).toEqual({ city: ["oujda"] });
    expect(old).toMatchObject({ here: false, count: 4 }); // a filter that no longer exists is dropped, as everywhere
    expect(savedTabs(saved, spec, "/admin/x", new URLSearchParams("q=sal"), count)[0]).toMatchObject({ here: false, count: 3 });
  });
});
