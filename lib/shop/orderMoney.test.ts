import { describe, expect, it } from "vitest";
import { cToDh, dhToC, orderMoneyC, orderTotals } from "./orderMoney";

describe("web order money (CON-210)", () => {
  it("stores the cart's whole dirhams as centimes, nothing paid yet", () => {
    expect(orderMoneyC({ subtotal: 4200, delivery: 50, total: 4250, deposit: 900 }))
      .toEqual({ subtotal_c: 420000, delivery_c: 5000, total_c: 425000, deposit_c: 90000, paid_c: 0 });
  });

  it("reads a stored order back as the totals the confirmation shows", () => {
    const money = orderMoneyC({ subtotal: 4200, delivery: 50, total: 4250, deposit: 900 });
    expect(orderTotals({ ...money, has_estimate: true }))
      .toEqual({ subtotal: 4200, delivery: 50, total: 4250, deposit: 900, balance: 3350, custom: true, estimate: true });
    expect(orderTotals({ subtotal_c: 120000, delivery_c: 0, total_c: 120000, deposit_c: 0, has_estimate: false }))
      .toMatchObject({ deposit: 0, balance: 1200, custom: false });
  });

  it("goes both ways without drift, centimes included", () => {
    for (const dh of [0, 1, 50, 1999, 4250, 123456]) expect(cToDh(dhToC(dh))).toBe(dh);
    expect(dhToC(19.99)).toBe(1999);
    expect(dhToC(0.1 + 0.2)).toBe(30);
  });
});
