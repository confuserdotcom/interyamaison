import { describe, expect, test } from "vitest";
import { formatMAD, parseMAD, percentOf, toInput } from "./money";

describe("formatMAD", () => {
  test("groups thousands the French way and shows cents only when there are some", () => {
    expect(formatMAD(255000)).toBe("2 550 MAD");
    expect(formatMAD(255050)).toBe("2 550,50 MAD");
    expect(formatMAD(5)).toBe("0,05 MAD");
    expect(formatMAD(0)).toBe("0 MAD");
    expect(formatMAD(123456789)).toBe("1 234 567,89 MAD");
  });
  test("money going back carries a minus", () => {
    expect(formatMAD(-10000)).toBe("−100 MAD");
  });
});

describe("parseMAD", () => {
  test.each([
    ["2550", 255000], ["2 550", 255000], ["2 550", 255000], ["2550,5", 255050], ["2550.50", 255050],
    ["0,29", 29], ["1 200 DH", 120000], ["800 MAD", 80000], ["0", 0], ["1000000", 100000000],
  ])("%s is %i centimes", (s, c) => expect(parseMAD(s)).toBe(c));

  test.each(["", "abc", "-5", "1,234", "12,345,6", "1000001", "1e5", "2.550,50"])("%s is refused", (s) => {
    expect(parseMAD(s)).toBeNull();
  });

  test("an amount written for a field reads back the same", () => {
    for (const c of [0, 5, 29, 100, 255050, 100000000]) expect(parseMAD(toInput(c))).toBe(c);
  });
});

describe("percentOf", () => {
  test("rounds half up to the centime, like the database", () => {
    expect(percentOf(255000, 50)).toBe(127500);
    expect(percentOf(333, 50)).toBe(167);
    expect(percentOf(101, 30)).toBe(30);
    expect(percentOf(999, 0)).toBe(0);
    expect(percentOf(999, 100)).toBe(999);
  });
});
