// @vitest-environment jsdom
import { createElement as h, useEffect, useState } from "react";
import { type Root, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EARLY_TAPS, replayEarlyTaps } from "./earlyTaps";

const done: string[] = [];
/** a small buy box: two sizes, a quantity and the two buttons, as the real one holds them */
function Box() {
  const [size, setSize] = useState("60");
  const [qty, setQty] = useState(1);
  useEffect(() => { void replayEarlyTaps(document.querySelector(".buybox")!); }, []);
  const radio = (v: string) => h("input", { key: v, type: "radio", name: "s", id: `s${v}`, checked: size === v, onChange: () => setSize(v) });
  return h("div", { className: "buybox" },
    radio("60"), radio("80"),
    h("div", { className: "qty" },
      h("input", { id: "n", type: "text", value: String(qty), onChange: (e: { target: { value: string } }) => setQty(Number(e.target.value)) }),
      h("button", { id: "more", onClick: () => setQty(qty + 1) }, "+")),
    h("button", { className: "buy-now", onClick: () => done.push(`buy ${size} x${qty}`) }, "buy"),
    h("button", { id: "add", onClick: () => done.push(`add ${size} x${qty}`) }, h("span", null, "add")));
}
const $ = (s: string) => document.querySelector<HTMLInputElement>(s)!;
// no act(): it holds React's work back, and the point here is the order things happen in on a real page
let root: Root | undefined;
const settle = () => new Promise((r) => setTimeout(r, 60));
const hydrate = async () => { root = hydrateRoot($("#root"), h(Box)); await settle(); };

describe("early taps in the buy box (CON-429)", () => {
  beforeAll(() => { new Function(EARLY_TAPS)(); });
  afterEach(() => { root?.unmount(); root = undefined; });
  beforeEach(() => {
    done.length = 0;
    document.body.innerHTML = `<div id="root">${renderToString(h(Box))}</div>`;
  });

  it("carries out a tap made before hydration, once", async () => {
    $("#add span").click();
    expect(done).toEqual([]);
    await hydrate();
    expect(done).toEqual(["add 60 x1"]);
  });

  it("impatient taps on the same button are one tap", async () => {
    $("#add").click(); $("#add").click(); $("#add").click();
    await hydrate();
    expect(done).toEqual(["add 60 x1"]);
  });

  it("adds the size and the quantity chosen before hydration", async () => {
    $("#s80").click(); $("#more").click(); $("#more").click(); $("#add").click();
    await hydrate();
    expect(done).toEqual(["add 80 x3"]);
    expect($("#s80").checked).toBe(true);
  });

  it("keeps a size picked early even when no button was tapped", async () => {
    $("#s80").click();
    await hydrate();
    expect(done).toEqual([]);
    expect($("#s80").checked).toBe(true);
    $("#add").click();
    expect(done).toEqual(["add 80 x1"]);
  });

  it("keeps a quantity typed early", async () => {
    $("#n").value = "4";
    $("#n").dispatchEvent(new Event("input", { bubbles: true }));
    $("#add").click();
    await hydrate();
    expect(done).toEqual(["add 60 x4"]);
  });

  it("a choice made after the tap does not change what was tapped", async () => {
    $("#add").click(); $("#s80").click();
    await hydrate();
    expect(done).toEqual(["add 60 x1"]);
    expect($("#s80").checked).toBe(true);
  });

  it("nothing follows 'order now', which leaves the page", async () => {
    $(".buy-now").click(); $("#add").click();
    await hydrate();
    expect(done).toEqual(["buy 60 x1"]);
  });

  it("once the box is live, taps go straight to it", async () => {
    await hydrate();
    $("#add").click(); await settle();
    $("#add").click(); await settle();
    expect(done).toEqual(["add 60 x1", "add 60 x1"]);
  });
});
