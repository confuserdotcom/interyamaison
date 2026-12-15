import { expect, test } from "vitest";
import { slugFrom } from "./slug";

test("a title becomes a web address in plain lowercase words", () => {
  expect(slugFrom("Miroir arche laiton")).toBe("miroir-arche-laiton");
  expect(slugFrom("  Miroir d'entrée étroite  ")).toBe("miroir-d-entree-etroite");
  expect(slugFrom("Néon LED « Bienvenue » — 2026 !")).toBe("neon-led-bienvenue-2026");
  expect(slugFrom("Œuvre & cœur")).toBe("oeuvre-coeur");
});

test("it stays within 80 characters and never ends on a dash", () => {
  const s = slugFrom("mot ".repeat(40));
  expect(s.length).toBeLessThanOrEqual(80);
  expect(s.endsWith("-")).toBe(false);
  expect(s).toMatch(/^[a-z0-9-]+$/);
});

test("nothing usable gives an empty address", () => {
  expect(slugFrom("!!! ???")).toBe("");
  expect(slugFrom("")).toBe("");
});
