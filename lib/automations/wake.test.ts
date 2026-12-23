import { describe, expect, it } from "vitest";
import { lastRun, ticketOf } from "./wake";

const T = "0123456789abcdef".repeat(4);

describe("ticketOf", () => {
  it("reads a ticket", () => expect(ticketOf(`Ticket ${T}`)).toBe(T));
  it.each([null, "", T, `Bearer ${T}`, `ticket ${T}`, `Ticket ${T}0`, `Ticket ${T.slice(1)}`, `Ticket ${T.toUpperCase()}`, `Ticket ${T}\n`, `Ticket  ${T}`])("refuses %j", (h) => expect(ticketOf(h)).toBeNull());
});

describe("lastRun", () => {
  const now = new Date("2026-12-23T10:00:00Z");
  it("is fine up to an hour, late after", () => {
    expect(lastRun("2026-12-23T09:00:00Z", now)).toEqual({ state: "ok", at: "2026-12-23T09:00:00Z" });
    expect(lastRun("2026-12-23T08:59:59Z", now).state).toBe("late");
  });
  it("says so when there was none", () => expect(lastRun(null, now)).toEqual({ state: "never" }));
});
