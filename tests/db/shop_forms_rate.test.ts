import { describe, expect, test } from "vitest";
import { service } from "./clients";

const hash = () => `test-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const rate = async (fn: "order_rate" | "lead_rate", h: string) => {
  const { error } = await service().rpc(fn, { p_ip_hash: h });
  return error?.message === "rate_limited";
};

describe("shop forms rate limits (CON-100)", () => {
  test("the 6th order an hour from one address is refused", async () => {
    const h = hash();
    for (let i = 0; i < 5; i++) expect(await rate("order_rate", h)).toBe(false);
    expect(await rate("order_rate", h)).toBe(true);
    // another address is not affected
    expect(await rate("order_rate", hash())).toBe(false);
  });

  test("the 11th lead an hour from one address is refused", async () => {
    const h = hash();
    for (let i = 0; i < 10; i++) expect(await rate("lead_rate", h)).toBe(false);
    expect(await rate("lead_rate", h)).toBe(true);
  });

  test("an empty hash passes both limits (no ip known)", async () => {
    // when the server can't see the ip, it sends null, which the function treats as ''
    for (let i = 0; i < 100; i++) expect(await rate("order_rate", "")).toBe(false);
    for (let i = 0; i < 100; i++) expect(await rate("lead_rate", "")).toBe(false);
  });

  test("visitors and anon cannot call the rate functions", async () => {
    const anon = (await import("./clients")).anon();
    expect((await anon.rpc("order_rate", { p_ip_hash: hash() })).error?.code).toBe("42501");
    expect((await anon.rpc("lead_rate", { p_ip_hash: hash() })).error?.code).toBe("42501");
  });
});