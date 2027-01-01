import { describe, expect, it } from "vitest";
import { z } from "zod";
import { type ContactField, EMAIL, fieldOk } from "./checkoutFields";
import { checkoutSchema } from "./orderSchema";

// the page's rules are written out by hand so phones need not download zod: they must stay the server's
describe("the checkout page and the server accept the same contact details", () => {
  it("e-mail rule is zod's", () => expect(EMAIL.source).toBe(z.regexes.email.source));
  const long = (n: number) => "a".repeat(n);
  const values = ["", " ", "a", " a ", "ab", " ab ", long(60), long(61), long(80), long(81), ` ${long(80)} `, long(240), long(241), ` ${long(240)}  `,
    "0600000000", "+212 6 00 00 00 00", "06-00.00", "0600000", "+", "(06) 00000000", "1".repeat(20), "1".repeat(21), " 0600000000 ", "06000000a0",
    "a@b.co", " a@b.co ", "a@b", "@b.co", "a..b@c.co", ".a@b.co", "a.@b.co", "a+b_c-d'e@x-y.example.org", "é@b.co", "a@b.c", "a@-b.co", `${long(114)}@b.com`, `${long(115)}@b.com`, "a b@c.co", "a@b.co\n"];
  for (const f of ["name", "phone", "email", "city", "address"] as ContactField[])
    it(f, () => { for (const v of values) expect([v, fieldOk(f, v)]).toEqual([v, checkoutSchema.shape[f].safeParse(v).success]); });
});
