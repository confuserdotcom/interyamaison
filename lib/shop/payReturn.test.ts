import { describe, expect, it } from "vitest";
import { payReturn } from "./payReturn";

describe("payReturn", () => {
  it("an ordinary visit says nothing", () => {
    expect(payReturn({}, 0)).toEqual({ kind: "none" });
    expect(payReturn({ paye: "x" }, 150000)).toEqual({ kind: "none" });
  });

  it("the ok address alone is not a payment: it waits for the recorded amount to go up", () => {
    expect(payReturn({ paye: "1", avant: "0" }, 0)).toEqual({ kind: "confirming" });
    expect(payReturn({ paye: "1", avant: "150000" }, 150000)).toEqual({ kind: "confirming" });
  });

  it("received once the bank's confirmation is recorded, with what came in", () => {
    expect(payReturn({ paye: "1", avant: "0" }, 150000)).toEqual({ kind: "received", amount: 1500 });
    expect(payReturn({ paye: "1", avant: "150000" }, 500000)).toEqual({ kind: "received", amount: 3500 });
  });

  it("an older address without `avant` counts anything recorded", () => {
    expect(payReturn({ paye: "1" }, 0)).toEqual({ kind: "confirming" });
    expect(payReturn({ paye: "1" }, 150000)).toEqual({ kind: "received", amount: 1500 });
    expect(payReturn({ paye: "1", avant: "-5" }, 0)).toEqual({ kind: "confirming" });
  });

  it("the failure address is a failure; no order means nothing to say", () => {
    expect(payReturn({ paye: "0" }, 0)).toEqual({ kind: "failed" });
    expect(payReturn({ paye: "1", avant: "0" }, null)).toEqual({ kind: "none" });
  });
});
