import { describe, expect, it } from "vitest";
import { JOBS } from "../../scripts/photos/products.mjs";
import { SEED_PRODUCTS } from "@/lib/shop/catalog";
import { KEEP, RECIPE, plan, shotPrompt, storagePath, type PhotoJob } from "./shotPlan";

const mirror: PhotoJob = { slug: "m", category: "miroirs", product: "a round mirror", ref: "photos/x.jpg", finishes: [{ id: "oak", desc: "an oak frame" }] };

describe("shot plan", () => {
  it("has one photo job per seed product", () => {
    expect(JOBS.map((j: PhotoJob) => j.slug).sort()).toEqual(SEED_PRODUCTS.map((p) => p.slug).sort());
  });
  it("starts with the packshot and holds the four required shots", () => {
    const p = plan(mirror);
    expect(p[0]).toMatchObject({ shot: "packshot", required: true, finish: undefined });
    expect(p.filter((s) => s.required).map((s) => s.shot)).toEqual(["packshot", "angle", "macro", "room"]);
  });
  it("adds a packshot per finish, not required", () => {
    expect(plan(mirror).find((s) => s.finish === "oak")).toMatchObject({ shot: "packshot", required: false });
  });
  it("leaves optional shots and finishes out on request", () => {
    expect(plan(mirror, { optional: false }).map((s) => s.shot)).toEqual(["packshot", "angle", "macro", "room"]);
  });
  it("puts rooms in 16:9 and products in 4:5", () => {
    const p = plan(mirror);
    expect(p.find((s) => s.shot === "room")?.aspect).toBe("16:9");
    expect(p.find((s) => s.shot === "macro")?.aspect).toBe("4:5");
  });
  it("every prompt keeps the object and the house recipe", () => {
    const s = shotPrompt(mirror, "angle", mirror.finishes![0]);
    expect(s).toContain(KEEP);
    expect(s).toContain(RECIPE);
    expect(s).toContain("an oak frame");
  });
  it("stores at <slug>/<shot>[-<finish>]", () => {
    expect(storagePath("m", "packshot", undefined, "jpg")).toBe("m/packshot.jpg");
    expect(storagePath("m", "packshot", "oak", "jpg")).toBe("m/packshot-oak.jpg");
  });
});
