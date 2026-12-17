// What changes nothing on the piece must never change its price (CON-277). Found the hard way: pressing
// Enter after a neon's word added 1050 DH. Each case makes a change nobody can see and prices both.
import { describe, expect, it } from "vitest";
import { fromQuery, toQuery } from "@/lib/mirror";
import { MIRROR_LINKS, PIECE_LINKS } from "../linkFormat.fixtures";
import { type NeonSpec, neonFonts, neonHeight, neonSecondColor, pieceFromQuery, pieceToQuery } from "./pieces";
import { priceFor } from "./pricing";

const neon = (text: string, more: Partial<NeonSpec> = {}): NeonSpec => ({ ...(pieceFromQuery("neon", new URLSearchParams("w=90")) as NeonSpec), text, ...more });
const price = (p: NeonSpec) => priceFor({ from: "studio", spec: p }).unit;

const WORDS = ["Interya", "Good Vibes", "Bonne\nnuit", "L'atelier & co", "caf\u00e9", "مرحبا بكم", "a"];
const INVISIBLE: [string, (t: string) => string][] = [
  ["Enter after the words", (t) => t + "\n"],
  ["Enter before them", (t) => "\n" + t],
  ["blank lines all round, with spaces in them", (t) => "\n  \n" + t + "\n \n\n"],
  ["blank lines between the lines", (t) => t.replace("\n", "\n\n\n")],
  ["spaces after the words", (t) => t + "          "],
  ["spaces before them", (t) => "     " + t],
  ["several spaces between two words", (t) => t.replace(/ /g, "     ")],
  ["spaces at the end of every line", (t) => t.split("\n").map((l) => l + "   ").join("\n")],
  ["an accent typed as two characters", (t) => t.normalize("NFD")],
  ["characters nobody sees (zero width, direction marks)", (t) => "\u200F" + t + "\u200B\u200E"],
];

describe("a change nobody can see on a neon", () => {
  it.each(INVISIBLE)("%s: same price, same size, in every lettering and backing", (_, change) => {
    for (const t of WORDS) for (const font of neonFonts) for (const more of [{}, { backing: "black" as const, outdoor: true }, { icon: "star" as const }, { color2: "white" as const }]) {
      const a = neon(t, { font, ...more }), b = neon(change(t), { font, ...more });
      expect(price(b), JSON.stringify([t, font, more])).toBe(price(a));
      expect(neonHeight(b), JSON.stringify([t, font, more])).toBe(neonHeight(a));
    }
  });

  it("a second colour costs nothing while there is no second line to colour", () => {
    expect(neonSecondColor(neon("Interya\n", { color2: "white" }))).toBeUndefined();
    expect(price(neon("Interya\n  ", { color2: "white" }))).toBe(price(neon("Interya")));
    expect(price(neon("Bonne\nnuit", { color2: "white" }))).toBeGreaterThan(price(neon("Bonne\nnuit")));
  });

  it("a drawing costs the same whatever words were typed before it was chosen: they are not bent", () => {
    const drawn = (text: string) => price(neon(text, { image: "/uploads/logo.png" }));
    for (const t of ["", "a", "Barbershop Oujda 24h/24", "sal\nam", "\n\n"]) expect(drawn(t)).toBe(drawn("salam"));
  });

  it("the brightness and the effect are free, as the owner decided (CON-260, CON-265)", () => {
    for (const fx of ["pulse", "glitter", "flicker", "fade", "write"] as const) expect(price(neon("Interya", { fx, glow: 40 }))).toBe(price(neon("Interya")));
  });
});

describe("every piece", () => {
  it("costs the same once its link has been shared and opened again", () => {
    for (const [kind, link] of PIECE_LINKS) {
      const spec = pieceFromQuery(kind, new URLSearchParams(link));
      expect(priceFor({ from: "studio", spec: pieceFromQuery(kind, new URLSearchParams(pieceToQuery(spec))) }).unit, link).toBe(priceFor({ from: "studio", spec }).unit);
    }
    for (const link of MIRROR_LINKS) {
      const spec = fromQuery(new URLSearchParams(link));
      expect(priceFor({ from: "studio", spec: fromQuery(new URLSearchParams(toQuery(spec))) }).unit, link).toBe(priceFor({ from: "studio", spec }).unit);
    }
  });

  it("costs the same wherever it hangs and whatever room it is shown in", () => {
    for (const link of MIRROR_LINKS) {
      const spec = fromQuery(new URLSearchParams(link));
      expect(priceFor({ from: "studio", spec: { ...spec, x: 55, y: spec.y + 10, room: "bath", wall: "sage", floor: "concrete" } }).unit, link).toBe(priceFor({ from: "studio", spec }).unit);
    }
  });

  it("never gets cheaper by being made bigger", () => {
    const sizes: Record<string, [string, number[]][]> = { neon: [["w", [30, 60, 90, 130, 200]]], art: [["w", [30, 60, 100, 150]], ["h", [30, 80, 150, 200]]], wood: [["w", [30, 120, 250, 400]], ["h", [60, 150, 280]]], wallpaper: [["area", [2, 10, 30, 60]]] };
    for (const [kind, link] of PIECE_LINKS) for (const [key, steps] of sizes[kind]) {
      const p = steps.map((n) => { const q = new URLSearchParams(link); q.set(key, String(n)); return priceFor({ from: "studio", spec: pieceFromQuery(kind, q) }).unit; });
      expect([...p].sort((a, b) => a - b), `${link} ${key} ${steps}`).toEqual(p);
    }
  });
});
