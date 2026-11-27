import { describe, expect, it } from "vitest";
import { type Hit, groupHits, kindsFor } from "./kinds";

const h = (kind: Hit["kind"], id: string): Hit => ({ kind, id, ref: id, title: id, subtitle: null, status: null, href: `/x/${id}` });

describe("groupHits", () => {
  it("groups in a fixed order, keeps order inside a group, drops empty groups", () => {
    const g = groupHits([h("order", "o1"), h("client", "c1"), h("order", "o2"), h("supplier", "s1")]);
    expect(g.map((x) => x.kind)).toEqual(["client", "order", "supplier"]);
    expect(g[1].hits.map((x) => x.id)).toEqual(["o1", "o2"]);
    expect(g[0].label).toBe("Clients");
  });

  it("gives nothing for no hits", () => {
    expect(groupHits([])).toEqual([]);
  });
});

describe("kindsFor: what each role may find", () => {
  it("the owner finds everything", () => {
    expect([...kindsFor("owner")].sort()).toEqual(["client", "material", "order", "quote", "request", "supplier"]);
  });
  it("the artisan finds materials and suppliers only, never a client or an order", () => {
    expect([...kindsFor("artisan")].sort()).toEqual(["material", "supplier"]);
  });
  it("the accountant finds sales, materials and suppliers", () => {
    expect([...kindsFor("accountant")].sort()).toEqual(["client", "material", "order", "quote", "request", "supplier"]);
  });
  it("staff find sales and materials, and suppliers they receive from", () => {
    expect([...kindsFor("staff")].sort()).toEqual(["client", "material", "order", "quote", "request", "supplier"]);
  });
});
