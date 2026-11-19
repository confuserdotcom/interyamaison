import { describe, expect, test } from "vitest";
import { cleanUrl, isPrivatePath, pageKey, pageview, sizeBand, sourceOf, specEvents } from "./events";

const HOST = "interyamaison.vercel.app";

describe("where a visit comes from", () => {
  test("the campaign tag wins, then the referring site; our own pages open no visit", () => {
    expect(sourceOf("", null, HOST)).toBe("direct");
    expect(sourceOf("https://www.google.co.ma/", null, HOST)).toBe("google");
    expect(sourceOf("https://l.instagram.com/?u=x", null, HOST)).toBe("instagram");
    expect(sourceOf("https://m.facebook.com/", null, HOST)).toBe("facebook");
    expect(sourceOf("https://lm.facebook.com/l.php", null, HOST)).toBe("facebook");
    expect(sourceOf("https://web.whatsapp.com/", null, HOST)).toBe("whatsapp");
    expect(sourceOf("https://bing.com/", null, HOST)).toBe("other");
    expect(sourceOf(`https://${HOST}/fr`, null, HOST)).toBeNull();
    expect(sourceOf(`https://${HOST}/fr`, "instagram", HOST)).toBe("instagram");
    expect(sourceOf("", "ig", HOST)).toBe("instagram");
    expect(sourceOf("", "newsletter", HOST)).toBe("other");
    expect(sourceOf("not a url", null, HOST)).toBe("direct");
  });
});

describe("what a page view carries", () => {
  test("no query but the campaign tags, no hash", () => {
    expect(cleanUrl(`https://${HOST}/fr/configurateur?shape=arch&w=60&utm_source=ig&utm_campaign=ete#x`)).toEqual({
      url: `https://${HOST}/fr/configurateur?utm_source=ig&utm_campaign=ete`, path: "/fr/configurateur", utm: { utm_source: "ig", utm_campaign: "ete" },
    });
  });
  test("private links and the admin are never reported", () => {
    for (const p of ["/admin", "/admin/orders", "/suivi/abc", "/payer/xyz", "/api/requests"]) expect(isPrivatePath(p)).toBe(true);
    expect(isPrivatePath("/fr/administration")).toBe(false);
    expect(pageview(`https://${HOST}/suivi/secret-token`, "")).toBeNull();
  });
  test("the first page opens a visit with its source, the next ones don't", () => {
    expect(pageview(`https://${HOST}/fr/configurateur?shape=arch`, "https://www.google.com/")).toEqual({
      name: "$pageview",
      props: { $current_url: `https://${HOST}/fr/configurateur`, $pathname: "/fr/configurateur", page: "/configurateur", landing: true, source: "google" },
    });
    expect(pageview(`https://${HOST}/en`, `https://${HOST}/fr/configurateur`)!.props).toMatchObject({ page: "/", landing: false });
    expect(pageview(`https://${HOST}/en`, `https://${HOST}/fr`)!.props.source).toBeUndefined();
    expect(pageKey("/fr")).toBe("/");
    expect(pageKey("/en/journal/x")).toBe("/journal/x");
  });
});

describe("configurator steps", () => {
  const a = { shape: "arch", width: 60, height: 90, frame: "brass", glass: "clear", led: "none", thickness: "regular", bevel: false, antifog: false };
  test("a shape, a finish, an option: one event each; nothing when nothing changed", () => {
    expect(specEvents(a, a)).toEqual([]);
    expect(specEvents(a, { ...a, shape: "round" })).toEqual([{ name: "configurator_shape", props: { shape: "round" } }]);
    expect(specEvents(a, { ...a, frame: "oak", led: "back" })).toEqual([
      { name: "configurator_finish", props: { part: "frame", value: "oak" } },
      { name: "configurator_finish", props: { part: "led", value: "back" } },
    ]);
    expect(specEvents(a, { ...a, antifog: true })).toEqual([{ name: "configurator_option", props: { option: "antifog", on: true } }]);
    // the size goes on its own, once the sliders rest
    expect(specEvents(a, { ...a, width: 80 })).toEqual([]);
  });
  test("size bands match the dashboard's", () => {
    expect(sizeBand(50, 40)).toBe("lt60");
    expect(sizeBand(60, 90)).toBe("90-120");
    expect(sizeBand(200, 100)).toBe("ge160");
  });
});
