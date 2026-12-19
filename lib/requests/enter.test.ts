import { describe, expect, it } from "vitest";
import { EMPTY, type EnterValues, parseEnter, readEnter, topicOf } from "./enter";

const v = (x: Partial<EnterValues>): EnterValues => ({ ...EMPTY, name: "Salma B.", phone: "06 12 34 56 78", message: "Un miroir rond pour l'entrée", ...x });

describe("a request the team writes down (CON-313)", () => {
  it("takes a Moroccan number in any spelling, and keeps the channel", () => {
    const r = parseEnter(v({ channel: "showroom", city: "Oujda" }));
    expect(r).toMatchObject({ ok: true, row: { source: "showroom", phone: "+212612345678", city: "Oujda", email: null, topic: "Un miroir rond pour l'entrée" } });
  });

  it("asks for a name, a phone and what they want", () => {
    const r = parseEnter({ ...EMPTY });
    expect(r.ok).toBe(false);
    expect(Object.keys(!r.ok ? r.errors : {}).sort()).toEqual(["message", "name", "phone"]);
  });

  it("refuses a number that is not one, and an e-mail that is not complete", () => {
    const r = parseEnter(v({ phone: "0612", email: "salma@" }));
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["email", "phone"]);
  });

  it("writes the sizes under what they want; a size is whole centimetres up to 10 m", () => {
    expect(parseEnter(v({ width: "80", height: "120" }))).toMatchObject({ row: { message: "Un miroir rond pour l'entrée\n\nDimensions : 80 × 120 cm" } });
    expect(parseEnter(v({ width: "80" }))).toMatchObject({ row: { message: "Un miroir rond pour l'entrée\n\nDimensions : largeur 80 cm" } });
    const bad = parseEnter(v({ width: "80,5", height: "1200" }));
    expect(!bad.ok && Object.keys(bad.errors).sort()).toEqual(["height", "width"]);
  });

  it("reads a form: trims, lower-cases the e-mail, and an unknown channel is the phone", () => {
    const f = new Map<string, string>([["name", "  Salma  "], ["email", "Salma@Example.COM"], ["channel", "configurator"]]);
    expect(readEnter((k) => f.get(k))).toMatchObject({ name: "Salma", email: "salma@example.com", channel: "phone" });
  });

  it("the list's topic is the first line, cut at a word", () => {
    expect(topicOf("Un miroir\nde 80 cm")).toBe("Un miroir");
    const long = "Un grand miroir arche en laiton pour l'entrée de la maison, avec un éclairage LED tout autour";
    const t = topicOf(long);
    expect(t.length).toBeLessThanOrEqual(81);
    expect(t.endsWith("…")).toBe(true);
    expect(long.startsWith(t.slice(0, -1))).toBe(true);
  });
});
