import { describe, expect, it } from "vitest";
import { BUSINESS, mapsPage, whatsappLink } from "./business";
import { businessLd } from "@/components/BusinessLd";
import { BUSINESS_ID } from "./ld";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

describe("business facts", () => {
  it("uses the confirmed brand name", () => {
    expect(BUSINESS.name).toBe("Interya");
  });
  it("WhatsApp is the client's 07 13 52 06 15, and also the first phone", () => {
    expect(BUSINESS.whatsapp).toBe("212713520615");
    expect(BUSINESS.phones[0].replace(/\D/g, "")).toBe(BUSINESS.whatsapp);
    const link = whatsappLink(BUSINESS, "Bonjour");
    expect(link).toBe("https://wa.me/212713520615?text=Bonjour");
  });
  it("hours read the same in both languages and Friday is closed", () => {
    expect(BUSINESS.hours.fr).toHaveLength(2);
    expect(BUSINESS.hours.en).toHaveLength(2);
    expect(BUSINESS.hours.fr![1]).toMatch(/Vendredi.*fermé/);
    expect(BUSINESS.hours.en![1]).toMatch(/Friday.*closed/);
    for (const o of BUSINESS.openingHours) expect(o.days).not.toContain("Friday");
    expect(BUSINESS.openingHours.map((o) => `${o.opens}-${o.closes}`)).toEqual(["10:30-13:00", "16:00-20:00"]);
  });
  it("the shop is placed in Oujda", () => {
    expect(BUSINESS.geo.lat).toBeGreaterThan(34.6);
    expect(BUSINESS.geo.lat).toBeLessThan(34.75);
    expect(BUSINESS.geo.lng).toBeGreaterThan(-2.0);
    expect(BUSINESS.geo.lng).toBeLessThan(-1.85);
    // the atelier's own Google Maps page, also in place of the old stored link to a bare point (CON-292)
    expect(BUSINESS.mapsUrl).toBe("https://maps.app.goo.gl/GvjZSDx8rQYPTu9d6");
    expect(mapsPage("https://www.google.com/maps/search/?api=1&query=8C6WM3J8%2B3CM")).toBe(BUSINESS.mapsUrl);
    expect(mapsPage("https://maps.app.goo.gl/other")).toBe("https://maps.app.goo.gl/other");
    expect(mapsPage(null)).toBeNull();
  });
});

describe("schema.org data", () => {
  const ld = businessLd(BUSINESS);
  it("names the shop, its phone, address and hours", () => {
    expect(ld.name).toBe("Interya");
    expect(ld["@id"]).toBe(BUSINESS_ID);
    expect(ld.url).not.toMatch(/\/(fr|en)$/); // one business, whatever the page's language
    expect(ld.telephone).toBe("+212713520615");
    expect(ld.address.streetAddress).toBe("Bd Mbarek Bekkay");
    expect(ld.address.addressLocality).toBe("Oujda");
    expect(ld.openingHoursSpecification).toHaveLength(2);
    expect(JSON.stringify(ld)).not.toContain("Friday");
  });
});

describe("old name", () => {
  it("'Interya Maison' is gone from the code and copy", () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(tsx?|css)$/.test(f) && !f.endsWith(".test.ts") && readFileSync(p, "utf8").includes("Interya Maison")) hits.push(p);
      }
    };
    ["app", "components", "lib"].forEach(walk);
    expect(hits).toEqual([]);
  });
});
