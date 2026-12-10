import { describe, expect, it } from "vitest";
import { ORDER_TABS } from "@/lib/quotes/labels";
import {
  type AtelierRow, type WebRow, atelierStatuses, legacyShopHref, mergePage, sourceOf, stageOf, webLeft, webSearchFilter, webStatuses,
} from "./list";

const a = (n: number, at: string): AtelierRow => ({
  id: `id${n}`, number: `C-2026-${n}`, status: "confirmed", left_c: 0, held_c: 0, due_on: null, created_at: at, client_name: "A", client_phone: null,
});
const w = (ref: string, at: string, more: Partial<WebRow> = {}): WebRow => ({
  ref, status: "new", payment_status: "unpaid", payment_method: "cod", total: 1000, paid: 0, created_at: at, customer_name: "W", phone: "0600000000", city: "Oujda", has_estimate: false, ...more,
});

describe("source (CON-82)", () => {
  it("reads ?source=atelier or site, anything else is both", () => {
    expect(sourceOf("site")).toBe("site");
    expect(sourceOf("atelier")).toBe("atelier");
    expect(sourceOf("web")).toBe("all");
    expect(sourceOf(undefined)).toBe("all");
  });
  it("sends the old shop list to the Orders list, on the stage that holds the same orders", () => {
    expect(legacyShopHref(undefined)).toBe("/admin/orders?source=site");
    expect(legacyShopHref("toutes")).toBe("/admin/orders?source=site");
    expect(legacyShopHref("new")).toBe("/admin/orders?source=site&stage=confirm");
    expect(legacyShopHref("in_production")).toBe("/admin/orders?source=site");
    expect(legacyShopHref("delivered")).toBe("/admin/orders?source=site&stage=delivered");
    expect(legacyShopHref("cancelled")).toBe("/admin/orders?source=site&stage=cancelled");
    expect(legacyShopHref("../x")).toBe("/admin/orders?source=site");
  });
});

describe("stages", () => {
  it("keeps the old atelier tabs, so ?tab= links still land on the same orders", () => {
    for (const t of Object.keys(ORDER_TABS) as (keyof typeof ORDER_TABS)[]) {
      expect(stageOf({ tab: t })).toBe(t);
      expect([...atelierStatuses(t)].sort()).toEqual([...ORDER_TABS[t].statuses].sort());
    }
  });
  it("prefers ?stage= and falls back to open", () => {
    expect(stageOf({ stage: "confirm", tab: "delivered" })).toBe("confirm");
    expect(stageOf({ stage: "nope" })).toBe("open");
    expect(stageOf({})).toBe("open");
  });
  it("puts a new web order both in open and in to confirm; atelier orders are never to confirm", () => {
    expect(webStatuses("open")).toContain("new");
    expect(webStatuses("confirm")).toEqual(["new"]);
    expect(atelierStatuses("confirm")).toEqual([]);
  });
  it("never lists a cancelled order outside Annulées", () => {
    for (const s of ["open", "confirm", "unpaid", "delivered"] as const) {
      expect(webStatuses(s)).not.toContain("cancelled");
      expect(atelierStatuses(s)).not.toContain("cancelled");
    }
  });
});

describe("webLeft", () => {
  it("is what is still to pay", () => expect(webLeft(w("W1", "x", { paid: 300 }))).toBe(700));
  it("is nothing once paid, refunded or cancelled", () => {
    expect(webLeft(w("W1", "x", { payment_status: "paid" }))).toBeNull();
    expect(webLeft(w("W1", "x", { payment_status: "refunded" }))).toBeNull();
    expect(webLeft(w("W1", "x", { status: "cancelled" }))).toBeNull();
    expect(webLeft(w("W1", "x", { paid: 1000 }))).toBeNull();
  });
});

describe("mergePage", () => {
  const atelier = [a(3, "2026-12-05"), a(1, "2026-12-01")];
  const web = [w("W4", "2026-12-06"), w("W2", "2026-12-03")];
  it("merges both tables newest first", () => {
    expect(mergePage(atelier, web, 1, 10).items.map((r) => r.number)).toEqual(["W4", "C-2026-3", "W2", "C-2026-1"]);
  });
  it("links each row to its own page", () => {
    const [web4, at3] = mergePage(atelier, web, 1, 10).items;
    expect(web4.href).toBe("/admin/commandes/W4");
    expect(at3.href).toBe("/admin/orders/C-2026-3");
  });
  it("pages, and says when there is more", () => {
    expect(mergePage(atelier, web, 1, 3)).toMatchObject({ more: true });
    const p2 = mergePage(atelier, web, 2, 3);
    expect(p2.items.map((r) => r.number)).toEqual(["C-2026-1"]);
    expect(p2.more).toBe(false);
  });
  it("is stable when two orders share a time", () => {
    const keys = (x: AtelierRow[], y: WebRow[]) => mergePage(x, y, 1, 5).items.map((r) => r.key);
    expect(keys([a(9, "t")], [w("W9", "t")])).toEqual(["a:id9", "w:W9"]);
    expect(keys([a(9, "t"), a(8, "t")], [])).toEqual(["a:id8", "a:id9"]);
  });
});

describe("webSearchFilter", () => {
  it("searches reference, name and e-mail", () => expect(webSearchFilter("W-12")).toBe("ref.ilike.*W-12*,customer_name.ilike.*W-12*,email.ilike.*W-12*"));
  it("adds the phone for numbers, without the leading zero", () => expect(webSearchFilter("0612 34")).toContain("phone.ilike.*61234*"));
  it("drops characters that would break the filter", () => expect(webSearchFilter("a,(b)*")).toBe("ref.ilike.*a b*,customer_name.ilike.*a b*,email.ilike.*a b*"));
  it("is null when empty", () => expect(webSearchFilter("  ")).toBeNull());
});
