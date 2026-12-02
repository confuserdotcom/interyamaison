import { describe, expect, test } from "vitest";
import { amountInWords, englishNumber, frenchNumber } from "./words";

describe("frenchNumber", () => {
  test.each([
    [0, "zéro"], [1, "un"], [16, "seize"], [17, "dix-sept"], [21, "vingt et un"], [22, "vingt-deux"],
    [61, "soixante et un"], [70, "soixante-dix"], [71, "soixante et onze"], [77, "soixante-dix-sept"],
    [80, "quatre-vingts"], [81, "quatre-vingt-un"], [90, "quatre-vingt-dix"], [91, "quatre-vingt-onze"], [99, "quatre-vingt-dix-neuf"],
    [100, "cent"], [101, "cent un"], [200, "deux cents"], [201, "deux cent un"], [280, "deux cent quatre-vingts"],
    [1000, "mille"], [1001, "mille un"], [2550, "deux mille cinq cent cinquante"], [80000, "quatre-vingt mille"],
    [200000, "deux cent mille"], [999999, "neuf cent quatre-vingt-dix-neuf mille neuf cent quatre-vingt-dix-neuf"],
    [1000000, "un million"], [2000000, "deux millions"],
  ])("%i", (n, w) => expect(frenchNumber(n)).toBe(w));
});

describe("englishNumber", () => {
  test.each([[0, "zero"], [15, "fifteen"], [42, "forty-two"], [100, "one hundred"], [2550, "two thousand five hundred fifty"], [1000000, "one million"]])(
    "%i", (n, w) => expect(englishNumber(n)).toBe(w));
});

describe("amountInWords", () => {
  test("dirhams and centimes", () => {
    expect(amountInWords(255000, "fr")).toBe("deux mille cinq cent cinquante dirhams");
    expect(amountInWords(255050, "fr")).toBe("deux mille cinq cent cinquante dirhams et cinquante centimes");
    expect(amountInWords(101, "fr")).toBe("un dirham et un centime");
    expect(amountInWords(100000000, "fr")).toBe("un million de dirhams");
    expect(amountInWords(255050, "en")).toBe("two thousand five hundred fifty dirhams and fifty centimes");
    expect(amountInWords(-100, "fr")).toBe("un dirham");
  });
});
