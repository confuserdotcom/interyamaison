import { describe, expect, it } from "vitest";
import { z } from "zod";
import { CAPS } from "@/lib/admin/permissions/matrix";
import { COMMANDS, commandNamed } from "./registry";
import { screenMessage } from "./screen";
import { RUNGS } from "./types";

describe("commands registry", () => {
  it("holds each command once, under a stable domain.verb name", () => {
    const names = COMMANDS.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(n).toMatch(/^[a-z]+\.[a-z_]+$/);
    for (const c of COMMANDS) expect(commandNamed(c.name)).toBe(c);
    expect(commandNamed("nope.nothing")).toBeUndefined();
  });

  it.each(COMMANDS.map((c) => [c.name, c] as const))("%s: a capability from the matrix, a rung and a label in both languages", (_, c) => {
    expect(Object.keys(CAPS)).toContain(c.cap);
    expect(RUNGS).toContain(c.rung);
    expect(c.label.fr.trim()).not.toBe("");
    expect(c.label.en.trim()).not.toBe("");
  });

  // anything that reaches a client waits for the person's tap, and can show what would go out first
  it.each(COMMANDS.filter((c) => c.sends).map((c) => [c.name, c] as const))("%s: sends, so it is tap and has a preview", (_, c) => {
    expect(c.rung).toBe("tap");
    expect(c.preview).toBeTypeOf("function");
  });

  // the assistant and the MCP server describe each command's input to the model as JSON Schema
  it.each(COMMANDS.map((c) => [c.name, c] as const))("%s: its input can be described as JSON Schema", (_, c) => {
    expect(z.toJSONSchema(c.input, { io: "input" })).toMatchObject({ type: "object" });
  });
});

describe("screenMessage", () => {
  it("gives each outcome the screen's wording, and lets a screen name an old page better", () => {
    expect(screenMessage({ ok: false, refused: "login" })).toBe("Session expirée. Reconnectez-vous.");
    expect(screenMessage({ ok: false, refused: "mfa" })).toBe("Vous n’avez pas accès à cette action.");
    expect(screenMessage({ ok: false, malformed: ["id: invalid_format"] })).toBe("Page périmée. Rechargez-la.");
    expect(screenMessage({ ok: false, malformed: [] }, "Produit inconnu.")).toBe("Produit inconnu.");
    expect(screenMessage({ ok: false, conflict: "Changé entre-temps." })).toBe("Changé entre-temps.");
    expect(screenMessage({ ok: false, failed: "Réessayez." })).toBe("Réessayez.");
  });
});
