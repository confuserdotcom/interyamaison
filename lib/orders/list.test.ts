import { describe, expect, it } from "vitest";
import { parseView } from "@/lib/admin/views/query";
import { type WebRow, fromAtelier, fromWeb, legacyShopHref, webLeftC } from "./list";
import { ordersView } from "./view";
const w = (ref: string, at: string, more: Partial<WebRow> = {}): WebRow => ({
  ref, status: "new", payment_status: "unpaid", payment_method: "cod", total_c: 100000, paid_c: 0, created_at: at, customer_name: "W", phone: "0600000000", city: "Oujda", has_estimate: false, ...more,
});

describe("old shop links (CON-82, CON-133)", () => {
  const f = (href: string) => parseView(ordersView, new URL(href, "http://x").searchParams).f;
  it("send the old shop list to the Orders list, on the stage that holds the same orders", () => {
    expect(f(legacyShopHref(undefined))).toEqual({ source: ["site"], stage: ["open"] });
    expect(f(legacyShopHref("toutes"))).toEqual({ source: ["site"], stage: ["open"] });
    expect(f(legacyShopHref("new"))).toEqual({ source: ["site"], stage: ["confirm"] });
    expect(f(legacyShopHref("in_production"))).toEqual({ source: ["site"], stage: ["open"] });
    expect(f(legacyShopHref("delivered"))).toEqual({ source: ["site"], stage: ["delivered"] });
    expect(f(legacyShopHref("cancelled"))).toEqual({ source: ["site"], stage: ["cancelled"] });
    expect(f(legacyShopHref("../x"))).toEqual({ source: ["site"], stage: ["open"] });
  });
  it("are already in the view's own form, so the page does not redirect again", () => {
    expect(legacyShopHref("new")).toBe("/admin/orders?f=source%3Asite%2Cstage%3Aconfirm");
  });
});

describe("webLeftC", () => {
  it("is what is still to pay, in centimes", () => expect(webLeftC(w("W1", "x", { paid_c: 30000 }))).toBe(70000));
  it("is nothing once paid, refunded or cancelled", () => {
    expect(webLeftC(w("W1", "x", { payment_status: "paid" }))).toBeNull();
    expect(webLeftC(w("W1", "x", { payment_status: "refunded" }))).toBeNull();
    expect(webLeftC(w("W1", "x", { status: "cancelled" }))).toBeNull();
    expect(webLeftC(w("W1", "x", { paid_c: 100000 }))).toBeNull();
  });
});

describe("rows", () => {
  it("link each order to its own page", () => {
    expect(fromWeb(w("W4", "2026-12-06")).href).toBe("/admin/commandes/W4");
    expect(fromAtelier({ id: "id3", number: "C-2026-3", status: "confirmed", left_c: 0, held_c: 0, due_on: null, created_at: "t", client_name: "A", client_phone: null }).href).toBe("/admin/orders/C-2026-3");
  });
});
