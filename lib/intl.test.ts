import { describe, expect, it } from "vitest";
import { dateFormat, numberFormat } from "./intl";

describe("formatters", () => {
  it("are made once for the same arguments, and apart for others", () => {
    expect(numberFormat("fr", { maximumFractionDigits: 1 })).toBe(numberFormat("fr", { maximumFractionDigits: 1 }));
    expect(numberFormat("fr", { maximumFractionDigits: 1 })).not.toBe(numberFormat("fr", { maximumFractionDigits: 2 }));
    expect(numberFormat("en")).not.toBe(numberFormat("fr"));
    expect(dateFormat("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" }).format(new Date("2026-01-02T03:04:00Z"))).toBe("03:04");
  });
});
