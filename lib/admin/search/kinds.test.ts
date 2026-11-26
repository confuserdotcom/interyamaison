import { describe, expect, it } from "vitest";
import { type Hit, groupHits } from "./kinds";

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
