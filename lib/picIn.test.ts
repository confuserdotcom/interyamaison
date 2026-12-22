// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { PIC_IN } from "./picIn";

// jsdom never loads pictures: each test says what the browser would report
const img = (complete: boolean, naturalWidth = complete ? 640 : 0) => {
  const i = document.createElement("img");
  Object.defineProperty(i, "complete", { configurable: true, get: () => complete });
  Object.defineProperty(i, "naturalWidth", { configurable: true, get: () => naturalWidth });
  return i;
};
const loaded = (i: HTMLImageElement) => {
  Object.defineProperty(i, "complete", { get: () => true });
  Object.defineProperty(i, "naturalWidth", { get: () => 640 });
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("PIC_IN (CON-365, CON-403)", () => {
  beforeEach(() => {
    // a fresh document each time: the script adds listeners to it
    document.open(); document.write("<!doctype html><html><head></head><body></body></html>"); document.close();
    new Function(PIC_IN)();
  });

  it("marks scripts as running, so photos may start hidden", () => {
    expect(document.documentElement.classList.contains("js")).toBe(true);
  });

  it("shows a photo when its load or error event reaches the page", () => {
    const a = img(false), b = img(false);
    document.body.append(a, b);
    a.dispatchEvent(new Event("load"));
    b.dispatchEvent(new Event("error"));
    expect(a.hasAttribute("data-in")).toBe(true);
    expect(b.hasAttribute("data-in")).toBe(true);
  });

  it("shows a photo inserted already loaded, alone or inside a card", async () => {
    const a = img(true), card = document.createElement("span"), b = img(true);
    card.append(b);
    document.body.append(a, card);
    await tick();
    expect(a.hasAttribute("data-in")).toBe(true);
    expect(b.hasAttribute("data-in")).toBe(true);
  });

  it("shows a photo that finishes loading while it is off the page", async () => {
    const a = img(false);
    document.body.append(a);
    await tick();
    a.remove();
    // the event fires on the image alone: it never reaches document
    a.dispatchEvent(new Event("load"));
    expect(a.hasAttribute("data-in")).toBe(true);
  });

  it("shows a photo whose picture came without any event, at the page's load and after a scroll", async () => {
    const a = img(false), b = img(false);
    document.body.append(a, b);
    await tick();
    // Chrome filled it from another element's copy and holds its load event back
    loaded(a);
    window.dispatchEvent(new Event("load"));
    expect(a.hasAttribute("data-in")).toBe(true);
    loaded(b);
    expect(b.hasAttribute("data-in")).toBe(false);
    document.dispatchEvent(new Event("scrollend"));
    expect(b.hasAttribute("data-in")).toBe(true);
  });

  it("leaves a photo still loading hidden", async () => {
    const a = img(false), lazy = img(false);
    document.body.append(a, lazy);
    await tick();
    window.dispatchEvent(new Event("load"));
    document.dispatchEvent(new Event("scrollend"));
    expect(a.hasAttribute("data-in")).toBe(false);
    expect(lazy.hasAttribute("data-in")).toBe(false);
  });
});
