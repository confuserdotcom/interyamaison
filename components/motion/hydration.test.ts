// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { claimed, hydrated, whenClaimed } from "./hydration";

// the motion layer waits for React to claim what it animates (CON-347)
const FIBER = "__reactFiber$abc123";
const claim = (el: object) => Object.assign(el, { [FIBER]: {} });

describe("claimed", () => {
  it("is true once React has put its fiber on the node", () => {
    expect(claimed({ [FIBER]: {}, __reactProps$abc123: {} })).toBe(true);
  });
  it("is false for a node React has not hydrated yet", () => {
    expect(claimed({})).toBe(false);
    expect(claimed({ __reactProps: {} })).toBe(false);
  });
});

describe("hydrated", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    delete (document.body as unknown as Record<string, unknown>)[FIBER];
  });

  it("does not wait when React's fiber key is not where it expects (another React version)", async () => {
    document.body.innerHTML = `<figure data-parallax><img alt=""></figure>`;
    const t = performance.now();
    await hydrated("[data-parallax], [data-parallax] img, [data-magnetic]", 5000);
    expect(performance.now() - t).toBeLessThan(500);
  });

  it("waits until every picture the layer moves is claimed", async () => {
    claim(document.body);
    document.body.innerHTML = `<figure data-parallax><img alt=""></figure>`;
    const fig = document.querySelector("figure")!, img = document.querySelector("img")!;
    let done = false;
    const wait = hydrated("[data-parallax], [data-parallax] img", 5000).then(() => (done = true));
    await new Promise((r) => setTimeout(r, 250));
    expect(done).toBe(false);
    claim(fig); claim(img);
    await wait;
    expect(done).toBe(true);
  });

  it("starts anyway after the limit", async () => {
    claim(document.body);
    document.body.innerHTML = `<div data-magnetic></div>`;
    const t = performance.now();
    await hydrated("[data-magnetic]", 300);
    expect(performance.now() - t).toBeGreaterThanOrEqual(290);
  });
});

describe("whenClaimed", () => {
  afterEach(() => { delete (document.body as unknown as Record<string, unknown>)[FIBER]; });

  it("waits for that one node", async () => {
    claim(document.body);
    const el = document.createElement("span");
    let done = false;
    const wait = whenClaimed(el, 5000).then(() => (done = true));
    await new Promise((r) => setTimeout(r, 250));
    expect(done).toBe(false);
    claim(el);
    await wait;
    expect(done).toBe(true);
  });
});
