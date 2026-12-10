import { describe, expect, test } from "vitest";
import { formatPhone, formatPhoneIntl, phoneLike, toE164, waDigits } from "./phone";

describe("toE164", () => {
  test.each([
    ["06 12 34 56 78", "+212612345678"],
    ["0612345678", "+212612345678"],
    ["+212 612-345678", "+212612345678"],
    ["+212 (0)6 12 34 56 78", "+212612345678"],
    ["00212612345678", "+212612345678"],
    ["212612345678", "+212612345678"],
    ["0536 12 34 56", "+212536123456"],
    ["+33 6 12 34 56 78", "+33612345678"],
  ])("%s → %s", (input, out) => expect(toE164(input)).toBe(out));

  test.each(["", "12", "06 12 34", "+212 912345678", "abc", "0612345678999"])("rejects %s", (input) =>
    expect(toE164(input)).toBeNull());
});

test("waDigits drops the plus", () => expect(waDigits("+212612345678")).toBe("212612345678"));
test("formatPhone shows Moroccan numbers the local way", () => {
  expect(formatPhone("+212612345678")).toBe("06 12 34 56 78");
  expect(formatPhone("+33612345678")).toBe("+33612345678");
});
test("formatPhoneIntl keeps the public site's style", () => {
  expect(formatPhoneIntl("+212713520615")).toBe("+212 713-520615");
  expect(formatPhoneIntl("+33612345678")).toBe("+33612345678");
});
test("phoneLike finds a number however the shop's form wrote it", () => {
  const like = phoneLike("+212612345678")!;
  expect(like).toBe("%6%1%2%3%4%5%6%7%8%");
  // the same test Postgres `ilike` does, `%` = any run of characters
  const re = new RegExp(`^${like.replace(/%/g, ".*")}$`);
  for (const typed of ["06 12 34 56 78", "+212 6-12-34-56-78", "0612345678", "00212.612.345.678"]) expect(re.test(typed)).toBe(true);
  expect(re.test("06 12 34 56 79")).toBe(false);
  expect(phoneLike("+33612345678")).toBe("%3%3%6%1%2%3%4%5%6%7%8%");
});
