import { describe, expect, it } from "vitest";
import { eventForLink } from "./track";

const O = "https://interya.ma";

describe("eventForLink", () => {
  it("counts calls, emails and WhatsApp, with the page they came from", () => {
    expect(eventForLink("tel:+212713520615", O, "/fr/contact")).toEqual({ name: "call_click", props: { from: "/contact" } });
    expect(eventForLink("mailto:a@b.c?subject=x", O, "/en")).toEqual({ name: "email_click", props: { from: "/" } });
    expect(eventForLink("https://wa.me/212713520615?text=hi", O, "/fr/pieces/salon")).toEqual({ name: "whatsapp_click", props: { from: "/pieces/salon" } });
  });

  it("tells an idea opened in 3D from a plain visit to the configurator", () => {
    expect(eventForLink("/fr/configurateur", O, "/fr")?.name).toBe("configurator_open");
    expect(eventForLink("/en/configurateur?shape=arch&w=60", O, "/en/pieces/salon")?.name).toBe("idea_open_3d");
  });

  it("ignores every other link", () => {
    expect(eventForLink("/fr/atelier", O, "/fr")).toBeNull();
    expect(eventForLink("#rendez-vous", O, "/fr")).toBeNull();
    expect(eventForLink("https://www.instagram.com/interya.ma/", O, "/fr")).toBeNull();
    expect(eventForLink("https://elsewhere.com/fr/configurateur", O, "/fr")).toBeNull();
    expect(eventForLink("/fr/configurateur-old", O, "/fr")).toBeNull();
  });

  it("only strips a real language prefix", () => {
    expect(eventForLink("tel:1", O, "/french-page")?.props).toEqual({ from: "/french-page" });
  });
});
