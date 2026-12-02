import { describe, expect, it } from "vitest";
import { casePill, covered, isCaseKind, isCaseStatus, warrantyEnd } from "./labels";

describe("warranty", () => {
  it("adds 24 months by default", () => expect(warrantyEnd("2026-03-15")).toBe("2028-03-15"));
  it("clamps to the month's last day like Postgres", () => {
    expect(warrantyEnd("2026-01-31", 1)).toBe("2026-02-28");
    expect(warrantyEnd("2027-01-31", 1)).toBe("2027-02-28");
    expect(warrantyEnd("2026-02-29".replace("2026", "2028"), 12)).toBe("2029-02-28");
    expect(warrantyEnd("2026-11-30", 3)).toBe("2027-02-28");
  });
  it("crosses years", () => expect(warrantyEnd("2026-12-05", 1)).toBe("2027-01-05"));
  it("covers up to and including the last day", () => {
    expect(covered("2028-03-15", "2028-03-15")).toBe(true);
    expect(covered("2028-03-15", "2028-03-16")).toBe(false);
  });
});

describe("labels", () => {
  it("guards values from forms", () => {
    expect(isCaseKind("glass")).toBe(true);
    expect(isCaseKind("toString")).toBe(false);
    expect(isCaseStatus("resolved")).toBe(true);
    expect(isCaseStatus(null)).toBe(false);
  });
  it("pills match the status", () => {
    expect(casePill("open")).toBe("pill pill-bad");
    expect(casePill("resolved")).toBe("pill pill-ok");
  });
});
