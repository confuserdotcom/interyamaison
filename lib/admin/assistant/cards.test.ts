import { describe, expect, it, vi } from "vitest";
import { translator } from "@/lib/admin/i18n";
import { CHIPS, HEAD, READINGS, TITLE, recordLines, recordName, recordRef, rowView } from "./cards";

vi.mock("@/lib/track/send", () => ({ sendStageUpdate: vi.fn() }));
const { COMMANDS } = await import("@/lib/admin/commands/registry");
const { PLACE, commandOf } = await import("./tools");
const { KINDS, RECORDS } = await import("./records");

const fr = translator("fr"), en = translator("en");
const heads = RECORDS.order.heads;
const order = { ref: "C-2026-0301", href: "/admin/orders/C-2026-0301", cells: ["C-2026-0301", "Café Atlas", "En fabrication", "4 200,00 MAD", "1 200,00 MAD", "2026-12-18", "2026-11-02"] };
const ID = "00000000-0000-4000-8000-000000000009";

describe("the rows a tool gives, as the person reads them (CON-335)", () => {
  it("shows who, the state and what matters, in both languages", () => {
    expect(rowView({ kind: "order", heads }, order, fr)).toMatchObject({
      name: "Café Atlas", ref: "C-2026-0301", status: "En fabrication", facts: ["Promis pour le : 18/12/2026", "Reste à payer : 1 200,00 MAD"],
    });
    expect(rowView({ kind: "order", heads }, order, en).facts[0]).toBe("Promised for: 18/12/2026");
  });

  it("marks what is late today, and never shows an id", () => {
    const late = { ref: "order:1", href: "/admin/orders/1", cells: ["late", "Café Atlas", "Commande promise hier", ""] };
    expect(rowView({ kind: "today", heads: ["when", "who", "what", "detail"] }, late, en)).toMatchObject({ late: true, ref: null, facts: ["Commande promise hier"] });
    const client = { ref: ID, href: "/x", cells: [ID, "Sara", "Oujda", "", ""] };
    expect(rowView({ kind: "client", heads: RECORDS.client.heads }, client, fr)).toMatchObject({ name: "Sara", ref: null });
  });

  it("keeps the lines written for the model out of a record's card", () => {
    const lines = [...heads.map((h, i): [string, string] => [h, order.cells[i]]), ["workshop steps", "3 of 7"] as [string, string]];
    const card = { type: "record" as const, kind: "order" as const, ref: order.ref, href: order.href, lines };
    expect([recordName(card), recordRef(card)]).toEqual(["Café Atlas", "C-2026-0301"]);
    expect(recordLines(card, fr).map((l) => l.label)).toEqual(["Total", "Reste à payer", "Promis pour le", "Créé le"]);
  });

  it("has a word for every kind and every column the tools can send", () => {
    for (const k of KINDS) {
      expect(TITLE[k], k).toBeTruthy();
      for (const h of RECORDS[k].heads) if (h !== "ref") expect(HEAD[h], `${k}: ${h}`).toBeTruthy();
    }
  });

  it("chips and readings are commands that only read", () => {
    for (const c of CHIPS) expect(READINGS.has(c.tool)).toBe(true);
    for (const r of READINGS) expect(commandOf(r)?.rung, r).toBe("read");
  });

  it("every command that changes something has a page to do it on", () => {
    for (const c of COMMANDS.filter((x) => x.rung !== "read")) expect(PLACE[c.name.split(".")[0]], c.name).toMatch(/^\/admin/);
  });
});
