import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { exitsWithFailures } from "./exitRule";

describe("exitsWithFailures", () => {
  it("accepts the two house endings", () => {
    expect(exitsWithFailures(`const { check, done } = checker();\nprocess.exit(done() ? 1 : 0);`)).toBe(true);
    expect(exitsWithFailures(`const { check, done } = checker();\nprocess.exit(done());`)).toBe(true);
  });

  it("refuses a bare done(), which exits 0 even after a FAIL (CON-59)", () => {
    expect(exitsWithFailures(`const { check, done } = checker();\nb.close();\ndone();\n`)).toBe(false);
  });

  it("ignores files that do not use the checker", () => {
    expect(exitsWithFailures(`export function checker() {}`)).toBe(true);
    expect(exitsWithFailures(`console.log("helper")`)).toBe(true);
  });
});

// every e2e script must hand its failure count to the exit code, or CI stays green on a FAIL
describe("scripts/e2e", () => {
  const dir = join(process.cwd(), "scripts/e2e");
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".mjs"))) {
    it(`${f} exits with its failure count`, () => {
      expect(exitsWithFailures(readFileSync(join(dir, f), "utf8"))).toBe(true);
    });
  }
});
