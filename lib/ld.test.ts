import { describe, expect, it } from "vitest";
import { breadcrumbLd, itemListLd, ldJson } from "./ld";
import { SITE_URL } from "./site";

describe("structured data (CON-206)", () => {
  it("numbers breadcrumbs from 1 with absolute addresses", () => {
    const ld = breadcrumbLd([{ name: "Interya", path: "/fr" }, { name: "Miroirs", path: "/fr/catalogue/miroirs" }]);
    expect(ld["@type"]).toBe("BreadcrumbList");
    expect(ld.itemListElement[1]).toEqual({ "@type": "ListItem", position: 2, name: "Miroirs", item: `${SITE_URL}/fr/catalogue/miroirs` });
  });
  it("lists items with their count", () => {
    const ld = itemListLd("Miroirs", [{ name: "A", path: "/fr/produit/a" }]);
    expect(ld.numberOfItems).toBe(1);
    expect(ld.itemListElement[0].url).toBe(`${SITE_URL}/fr/produit/a`);
  });
  it("never lets a name close the script tag", () => {
    expect(ldJson({ name: "</script><script>x" })).not.toContain("<");
  });
});
