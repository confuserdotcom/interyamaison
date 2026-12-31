import { describe, expect, test } from "vitest";
import { fromQuery } from "@/lib/mirror";
import { type OptionRule, type Product } from "./catalog";
import { SEED_PRODUCTS } from "./seed";
import { LUNE } from "./testLune";
<<<<<<< origin/main
import { type CartLine, priceLine } from "./order";
||||||| 8b8a5799
import { type CartLine, priceLine } from "./order";
=======
import { type CartLine } from "./order";
import { priceLine } from "./priceLine";
>>>>>>> HEAD
import { priceFor, priced, studioChoices, studioQuery } from "./pricing";
import { DEFAULT_SETTINGS } from "./settings";
import {
  type Configuration, CHECK_CAP, allConfigurations, checkRules, openingConfiguration, resolveConfiguration,
  ruleErrors, rulesToText, settle, textToRules,
} from "./rules";

const mirror = (q: string) => fromQuery(new URLSearchParams(q));
const why = { fr: "Raison.", en: "Reason." };
const rule = (r: Omit<OptionRule, "why">): OptionRule => ({ ...r, why });

/** a small product: 2 sizes, 2 finishes, LED (none, warm) and anti-fog (no, yes) */
const P = {
  variants: [{ id: "60", label: { fr: "60", en: "60" }, price: 1000 }, { id: "80", label: { fr: "80", en: "80" }, price: 1500 }],
  finishes: [{ id: "brass", label: { fr: "Laiton", en: "Brass" } }, { id: "black", label: { fr: "Noir", en: "Black" } }],
  options: [
    { id: "led", label: { fr: "LED", en: "LED" }, values: [{ id: "none", label: { fr: "Sans", en: "None" } }, { id: "warm", label: { fr: "Chaude", en: "Warm" }, delta: 300 }] },
    { id: "antifog", label: { fr: "Anti-buée", en: "Anti-fog" }, values: [{ id: "no", label: { fr: "Non", en: "No" } }, { id: "yes", label: { fr: "Oui", en: "Yes" }, delta: 450 }] },
  ],
  rules: [rule({ if: { led: "none" }, not: { antifog: ["yes"] } })],
} as unknown as Product;
const at = (size: string, finish: string, led: string, antifog: string): Configuration => ({ size, finish, choices: { led, antifog } });

describe("ruleErrors", () => {
  test("a configuration the rule covers is refused, the others pass", () => {
    expect(ruleErrors(P, at("60", "brass", "none", "yes"))).toEqual(P.rules);
    expect(ruleErrors(P, at("60", "brass", "warm", "yes"))).toEqual([]);
    expect(ruleErrors(P, at("60", "brass", "none", "no"))).toEqual([]);
  });
  test("size and finish can be named", () => {
    const p = { ...P, rules: [rule({ if: { size: "60", finish: "black" }, not: { led: ["warm"] } })] };
    expect(ruleErrors(p, at("60", "black", "warm", "no"))).toHaveLength(1);
    expect(ruleErrors(p, at("80", "black", "warm", "no"))).toHaveLength(0);
  });
  test("no rules, nothing refused", () => expect(ruleErrors({}, at("60", "brass", "none", "yes"))).toEqual([]));
});

describe("resolveConfiguration", () => {
  test("allowed: the configuration, with groups not sent at their first value", () => {
    expect(resolveConfiguration(P, { size: "80", finish: "black", choices: { led: "warm" } }))
      .toEqual({ ok: true, configuration: at("80", "black", "warm", "no") });
  });
  test("unknown size, finish or value: refused as unknown", () => {
    for (const sent of [{ size: "70" }, { size: "60", finish: "gold" }, { size: "60", choices: { led: "blue" } }, { size: "60", choices: { fixing: "x" } }] as Parameters<typeof resolveConfiguration>[1][])
      expect(resolveConfiguration(P, sent)).toEqual({ ok: false, reason: "unknown" });
  });
  test("a broken rule: refused with that rule, never corrected", () => {
    expect(resolveConfiguration(P, { size: "60", choices: { antifog: "yes" } })).toEqual({ ok: false, reason: "rule", rule: P.rules![0] });
  });
});

describe("settle", () => {
  test("the value picked stays; the clashing one moves to its first allowed value", () => {
    const s = settle(P, at("60", "brass", "none", "yes"), "led");
    expect(s.configuration).toEqual(at("60", "brass", "none", "no"));
    expect(s.moved).toEqual([{ key: "antifog", from: "yes", to: "no", rule: P.rules![0] }]);
  });
  test("when the value picked is the clash, what the rule depends on moves", () => {
    const s = settle(P, at("60", "brass", "none", "yes"), "antifog");
    expect(s.configuration).toEqual(at("60", "brass", "warm", "yes"));
    expect(s.moved.map((m) => m.key)).toEqual(["led"]);
  });
  test("an allowed configuration comes back as it was, and settling twice changes nothing", () => {
    for (const c of allConfigurations(P)!) for (const key of ["size", "finish", "led", "antifog"]) {
      const once = settle(P, c, key);
      expect(ruleErrors(P, once.configuration)).toEqual([]);
      if (!ruleErrors(P, c).length) expect(once).toEqual({ configuration: c, moved: [] });
      expect(settle(P, once.configuration, key).moved).toEqual([]);
    }
  });
  test("only the clashing keys change", () => {
    const s = settle(P, at("80", "black", "none", "yes"), "led");
    expect(s.configuration.size).toBe("80");
    expect(s.configuration.finish).toBe("black");
  });
});

describe("checkRules", () => {
  test("every seed product's rules can work", () => {
    for (const p of SEED_PRODUCTS) expect(checkRules(p), p.slug).toEqual([]);
  });
  test("names a key or a value the product does not have", () => {
    const e = checkRules({ ...P, rules: [rule({ if: { glass: "bronze" }, not: { antifog: ["maybe"] } })] });
    expect(e.join(" ")).toMatch(/« glass » n’est pas un choix/);
    expect(e.join(" ")).toMatch(/« antifog=maybe »/);
  });
  test("an empty side, a key on both sides, a missing reason", () => {
    expect(checkRules({ ...P, rules: [{ if: {}, not: {}, why: { fr: "", en: "x" } }] })).toHaveLength(3);
    expect(checkRules({ ...P, rules: [rule({ if: { led: "none" }, not: { led: ["warm"] } })] }).join(" ")).toMatch(/à la fois/);
  });
  test("the opening configuration must be allowed", () => {
    const e = checkRules({ ...P, rules: [rule({ if: { size: "60" }, not: { finish: ["brass"] } })] });
    expect(e.join(" ")).toMatch(/ouverture/);
  });
  test("a value nothing can reach", () => {
    const e = checkRules({ ...P, rules: [rule({ if: { antifog: "yes" }, not: { size: ["60", "80"] } })] });
    expect(e.join(" ")).toMatch(/« antifog=yes » ne peut jamais/);
  });
  test("past the cap, the product is refused", () => {
    const big = { ...P, options: Array.from({ length: 7 }, (_, i) => ({ id: `g${i}`, label: why, values: ["a", "b", "c", "d"].map((id) => ({ id, label: why })) })) };
    expect(allConfigurations(big)).toBeNull();
    expect(checkRules({ ...big, rules: [rule({ if: { g0: "b" }, not: { g1: ["b"] } })] }).join(" ")).toMatch(String(CHECK_CAP));
  });
});

describe("rules as text", () => {
  test("round trip", () => {
    const rules = [rule({ if: { size: "60", led: "none" }, not: { antifog: ["yes"], finish: ["brass", "black"] } })];
    expect(textToRules(rulesToText(rules))).toEqual({ rules });
  });
  test("a line without its arrow, or not code=value, says which line", () => {
    expect(textToRules("size=60 antifog=yes | a | b").error).toMatch(/^Ligne 1/);
    expect(textToRules("\nsize 60 -> antifog=yes | a | b").error).toMatch(/^Ligne 2/);
    expect(textToRules("size=60, size=80 -> antifog=yes | a | b").error).toMatch(/deux fois/);
  });
  test("empty text, no rule", () => expect(textToRules("  \n")).toEqual({ rules: [] }));
});

describe("Lune, the test product with options and a rule", () => {
  const lune = LUNE;
  test("opens allowed; 60 cm with anti-fog is refused at checkout, 80 cm is priced", () => {
    expect(ruleErrors(lune, openingConfiguration(lune))).toEqual([]);
    const priceOf = (id: string) => lune.variants.find((v) => v.id === id)!.price;
    const line = (variant: string, antifog: string): CartLine =>
      ({ id: "x", kind: "product", slug: lune.slug, variant, finish: "warm", choices: { antifog }, title: "", detail: "", qty: 1, unit: 1, estimate: false, madeToOrder: true, fragile: true });
    // through priced(), as checkout loads it: the rules must travel with the product
    expect(priceLine(line("60", "yes"), [priced(lune)], DEFAULT_SETTINGS)).toBeNull();
    expect(priceLine(line("60", "no"), [priced(lune)], DEFAULT_SETTINGS)?.unit).toBe(priceOf("60"));
    expect(priceLine(line("80", "yes"), [priced(lune)], DEFAULT_SETTINGS)?.unit).toBe(priceOf("80") + 450);
  });
  test("anti-fog goes to the studio and back with the same price", () => {
    const q = studioQuery(lune, "80", "warm", 1, { antifog: "yes" })!;
    expect(new URLSearchParams(q).get("fog")).toBe("1");
    const spec = mirror(q);
    expect(studioChoices(lune, spec)).toEqual({ antifog: "yes" });
    expect(priceFor({ from: "studio", spec, product: lune }).unit).toBe(priceFor({ from: "product", product: lune, variant: "80", finish: "warm", choices: { antifog: "yes" } }).unit);
    expect(studioChoices(lune, mirror(studioQuery(lune, "80", "warm")!))).toEqual({ antifog: "no" });
  });
});
