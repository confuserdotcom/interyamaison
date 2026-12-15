import { describe, expect, test } from "vitest";
import { CMI_ANSWER } from "./cmi";
import { shopPaymentAnswer } from "./shopPayment";

describe("shopPaymentAnswer: money is taken only when it is written", () => {
  test("recorded and already capture", () => {
    expect(shopPaymentAnswer({ data: "recorded", error: null })).toEqual({ answer: CMI_ANSWER.capture, outcome: "recorded" });
    expect(shopPaymentAnswer({ data: "already", error: null })).toEqual({ answer: CMI_ANSWER.capture, outcome: "already" });
  });

  test("a refusal from the function refuses, with its reason", () => {
    for (const m of ["not_found", "cancelled", "bad_amount", "over_left", "bad_external_id"]) {
      expect(shopPaymentAnswer({ data: null, error: { message: m } })).toEqual({ answer: CMI_ANSWER.refuse, outcome: "refused", reason: m });
    }
  });

  test("a database fault refuses, never captures", () => {
    expect(shopPaymentAnswer({ data: null, error: { message: "canceling statement due to statement timeout" } }))
      .toMatchObject({ answer: CMI_ANSWER.refuse, outcome: "fault" });
    expect(shopPaymentAnswer({ data: null, error: { message: "TypeError: fetch failed" } })).toMatchObject({ answer: CMI_ANSWER.refuse, outcome: "fault" });
  });

  test("an unexpected answer without an error refuses too", () => {
    expect(shopPaymentAnswer({ data: null, error: null })).toMatchObject({ answer: CMI_ANSWER.refuse, outcome: "fault" });
    expect(shopPaymentAnswer({ data: "ok", error: null })).toMatchObject({ answer: CMI_ANSWER.refuse, outcome: "fault" });
  });
});
