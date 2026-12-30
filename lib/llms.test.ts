import { describe, expect, it } from "vitest";
import { BUSINESS } from "./business";
import { llmsText } from "./llms";
import { HIDDEN_CATEGORIES, SHOWN_CATEGORIES, onQuote } from "./shop/catalog";
import { SEED_PRODUCTS } from "./shop/seed";
import { lowestPrice, priced } from "./shop/pricing";
import { DEFAULT_SETTINGS } from "./shop/settings";

const text = llmsText(BUSINESS, SEED_PRODUCTS, DEFAULT_SETTINGS, "https://example.ma");

describe("llms.txt (CON-126)", () => {
  it("starts with the name and a one-paragraph summary, as llmstxt.org asks", () => {
    expect(text.split("\n")[0]).toBe("# Interya");
    expect(text).toMatch(/\n> Interya is an atelier in Oujda, Morocco\./);
  });

  it("states the same phone numbers and e-mail as the site", () => {
    for (const p of BUSINESS.phones) expect(text).toContain(p);
    expect(text).toContain(BUSINESS.email);
  });

  it("gives each category its from price, computed by priceFor", () => {
    for (const c of SHOWN_CATEGORIES) expect(text).toContain(`(https://example.ma/fr/catalogue/${c.id})`);
    for (const id of HIDDEN_CATEGORIES) expect(text).not.toContain(`/catalogue/${id}`);
    const mirrors = SEED_PRODUCTS.filter((p) => p.category === "miroirs" && !onQuote(p));
    const from = Math.min(...mirrors.map((p) => lowestPrice(priced(p), DEFAULT_SETTINGS.rates).unit));
    expect(text).not.toContain("From 0");
    expect(text).toContain(`From ${from.toLocaleString("fr-FR").replace(/ /g, " ")} DH`);
  });

  it("lists every delivery zone with its price and days", () => {
    for (const z of DEFAULT_SETTINGS.zones) expect(text).toContain(`- ${z.name.en}:`);
    expect(text).toContain("free, 0–2 days");
  });
});
