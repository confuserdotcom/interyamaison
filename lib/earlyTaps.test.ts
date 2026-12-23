// @vitest-environment jsdom
import { createElement as h, useEffect, useState } from "react";
import { type Root, createRoot, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EARLY_TAPS, replayEarlyTaps, tappedEarly } from "./earlyTaps";

const done: string[] = [];
let replay: Promise<unknown> | undefined;
/** a small buy box: two sizes, a quantity and the two buttons, as the real one holds them */
function Box() {
  const [size, setSize] = useState("60");
  const [qty, setQty] = useState(1);
  useEffect(() => { replay = Promise.resolve(replayEarlyTaps(document.querySelector(".buybox")!)); }, []);
  const radio = (v: string) => h("input", { key: v, type: "radio", name: "s", id: `s${v}`, checked: size === v, onChange: () => setSize(v) });
  return h("div", { className: "buybox", "data-early": "" },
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
// hydration has no fixed length: on a slow machine 60 ms was over before React had started (CON-436)
const hydrate = async () => {
  replay = undefined;
  root = hydrateRoot($("#root"), h(Box));
  await expect.poll(() => !!replay, { timeout: 4000 }).toBe(true);
  await replay;
  await settle();
};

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

  // a button on its own: a heart, the menu, the filters
  const One = ({ name, skip, onTap = () => done.push("tap") }: { name: string; skip?: () => boolean; onTap?: () => void }) => {
    useEffect(() => { void replayEarlyTaps(document.querySelector("#one")!, skip); }, [skip]);
    return h("button", { id: "one", "data-early": name, onClick: onTap }, "one");
  };
  const draw = (name: string) => { document.body.innerHTML = `<div id="root">${renderToString(h(One, { name }))}</div>`; };

  it("a tap with nothing left to do is dropped (a piece already kept)", async () => {
    draw("");
    $("#one").click();
    root = hydrateRoot($("#root"), h(One, { name: "", skip: () => true }));
    await settle();
    expect(done).toEqual([]);
    $("#one").click();
    expect(done).toEqual(["tap"]);
  });

  it("a named button drawn anew gets the tap made on the old one, once", async () => {
    draw("filters");
    const old = $("#one");
    old.click(); old.click();
    expect(tappedEarly(old)).toBe(true);
    // what a Suspense fallback does: the old button goes, a new one takes its place
    $("#root").innerHTML = "";
    root = createRoot($("#root"));
    root.render(h(One, { name: "filters" }));
    await settle();
    expect($("#one")).not.toBe(old);
    expect(done).toEqual(["tap"]);
    expect(tappedEarly($("#one"))).toBe(false);
  });

  it("keeps a form's button from sending the form by itself", () => {
    document.body.innerHTML = `<form data-early=""><input name="phone" value="0600000000"><button type="submit">send</button></form>`;
    let sent = 0;
    $("form").addEventListener("submit", (e) => { e.preventDefault(); sent++; });
    $("button").click();
    expect(sent).toBe(0);
    expect(tappedEarly($("form"))).toBe(true);
  });

  it("leaves links and everything outside data-early alone", () => {
    document.body.innerHTML = `<div data-early=""><a href="#x">link</a></div><button id="free">free</button>`;
    let heard = 0;
    document.body.addEventListener("click", () => { heard++; });
    document.querySelector("a")!.click(); $("#free").click();
    expect(heard).toBe(2);
  });
});
