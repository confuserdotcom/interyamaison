import { describe, expect, it } from "vitest";
import { GO, goKeys, keyLabel, readKey, SHEET } from "./keys";
import { placesFor } from "./nav";

const k = (key: string, o: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean; typing: boolean }> = {}) => ({
  key, metaKey: false, ctrlKey: false, altKey: false, typing: false, ...o,
});

describe("readKey: one key map for the whole admin", () => {
  it("j and k move, x selects, Escape clears, ? opens the sheet", () => {
    expect(readKey(k("j"), false)).toEqual({ kind: "next" });
    expect(readKey(k("k"), false)).toEqual({ kind: "prev" });
    expect(readKey(k("x"), false)).toEqual({ kind: "select" });
    expect(readKey(k("Escape"), false)).toEqual({ kind: "clear" });
    expect(readKey(k("?"), false)).toEqual({ kind: "help" });
  });

  it("g starts a chord; the next letter goes to a page", () => {
    expect(readKey(k("g"), false)).toEqual({ kind: "chord" });
    expect(readKey(k("c"), true)).toEqual({ kind: "go", place: "clients" });
    expect(readKey(k("o"), true)).toEqual({ kind: "go", place: "orders" });
    expect(readKey(k("p"), true)).toEqual({ kind: "go", place: "production" });
    expect(readKey(k("C"), true)).toEqual({ kind: "go", place: "clients" });
  });

  it("a letter that names no page ends the chord and does nothing", () => {
    expect(readKey(k("z"), true)).toBeNull();
    expect(readKey(k("j"), true)).toBeNull();
  });

  it("nothing fires while typing in a field, except Escape", () => {
    for (const key of ["j", "k", "x", "?", "g"]) expect(readKey(k(key, { typing: true }), false)).toBeNull();
    expect(readKey(k("c", { typing: true }), true)).toBeNull();
    expect(readKey(k("Escape", { typing: true }), false)).toEqual({ kind: "clear" });
  });

  it("Cmd, Ctrl and Alt belong to the browser", () => {
    expect(readKey(k("k", { metaKey: true }), false)).toBeNull();
    expect(readKey(k("j", { ctrlKey: true }), false)).toBeNull();
    expect(readKey(k("g", { altKey: true }), false)).toBeNull();
  });

  it("keys owned elsewhere are left alone: / (search) and [ (sidebar)", () => {
    expect(readKey(k("/"), false)).toBeNull();
    expect(readKey(k("["), false)).toBeNull();
  });
});

describe("goKeys: only places the person may open", () => {
  it("the owner gets every g letter, each going to a real page", () => {
    const keys = goKeys(placesFor("owner"));
    expect(keys.map((x) => x.letter).sort()).toEqual(Object.keys(GO).sort());
    expect(keys.find((x) => x.letter === "c")).toMatchObject({ href: "/admin/clients", label: "Clients", en: "Clients" });
  });

  it("a role without sales gets no g c or g o", () => {
    const places = placesFor("owner").filter((p) => p.key !== "clients" && p.key !== "orders");
    const letters = goKeys(places).map((x) => x.letter);
    expect(letters).not.toContain("c");
    expect(letters).not.toContain("o");
    expect(letters).toContain("t");
  });

  it("every letter is a single key and unique", () => {
    const letters = Object.keys(GO);
    expect(new Set(letters).size).toBe(letters.length);
    for (const l of letters) expect(l).toMatch(/^[a-z]$/);
  });
});

describe("the sheet", () => {
  it("every line has fr and en", () => {
    for (const g of SHEET) {
      expect(g.fr && g.en).toBeTruthy();
      for (const l of g.lines) expect(l.fr && l.en && l.keys.length).toBeTruthy();
    }
  });

  it("key names follow the language", () => {
    expect(keyLabel("Entrée", "en")).toBe("Enter");
    expect(keyLabel("Échap", "en")).toBe("Esc");
    expect(keyLabel("Entrée", "fr")).toBe("Entrée");
    expect(keyLabel("j", "en")).toBe("j");
  });
});
