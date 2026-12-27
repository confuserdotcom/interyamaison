import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The public site's palette (app/galerie.css, CON-374), read from the stylesheet itself, so a colour
// changed there is checked here: every pair of text and ground the site uses reaches WCAG AA.
const css = readFileSync(new URL("../app/galerie.css", import.meta.url), "utf8");
const root = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
const night = css.slice(css.indexOf(':root[data-appearance="dark"]'));
const dark = night.slice(0, night.indexOf("}"));
const token = (name: string, from = root) => {
  const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(from);
  if (!m) throw new Error(`--${name} is not a #rrggbb colour in galerie.css`);
  return m[1];
};
const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe("the public palette reaches WCAG AA (CON-374)", () => {
  it.each([
    ["ink", "tadelakt", 4.5, "body text on the ground"],
    ["ink", "paper", 4.5, "body text on paper"],
    ["muted", "tadelakt", 4.5, "secondary text on the ground"],
    ["muted", "surface", 4.5, "secondary text on a card"],
    ["tadelakt", "cedar", 4.5, "light text on the dark bands"],
    ["brass-light", "cedar", 4.5, "brass text on the dark bands"],
    ["brass-text", "surface", 4.5, "small brass labels on cards"],
    ["brass", "tadelakt", 3, "brass lines and marks on the ground (non-text)"],
    ["error", "tadelakt", 4.5, "error text"],
    ["ok", "ok-bg", 4.5, "success text"],
  ] as const)("%s on %s: %s", (fg, bg, min, _what) => {
    expect(ratio(token(fg), token(bg))).toBeGreaterThanOrEqual(min);
  });

  // dark mode changes what lies on the page's ground; the dark bands keep the pairs above
  it.each([
    ["ink", "bg", 4.5, "body text"], ["ink", "paper", 4.5, "text on a raised panel"], ["ink", "surface", 4.5, "text on a card"],
    ["muted", "bg", 4.5, "secondary text"], ["muted", "paper", 4.5, "secondary text on a raised panel"], ["muted", "surface", 4.5, "secondary text on a card"],
    ["brass-text", "surface", 4.5, "small brass labels on cards"],
    ["brass", "bg", 4.5, "brass"], ["zellige", "bg", 4.5, "the green"], ["paper", "zellige", 4.5, "a badge"], ["bg", "ink", 4.5, "the main button"],
    ["error", "bg", 4.5, "error text"], ["error", "paper", 4.5, "error text on a panel"], ["ok", "ok-bg", 4.5, "success text"],
  ] as const)("dark: %s on %s: %s", (fg, bg, min, _what) => {
    expect(ratio(token(fg, dark), token(bg, dark))).toBeGreaterThanOrEqual(min);
  });
});
