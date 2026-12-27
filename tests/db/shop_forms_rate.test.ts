import { describe, expect, test } from "vitest";
import { service } from "./clients";

const hash = () => `test-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const rate = async (fn: "order_rate" | "lead_rate", h: string, device?: string) => {
  const { error } = await service().rpc(fn, { p_ip_hash: h, p_device: device });
  if (error && error.message !== "rate_limited") throw error;
  return error?.message === "rate_limited";
};

describe("shop forms rate limits (CON-100, CON-394)", () => {
  test("six phones on one mobile address can each order; one phone is refused at its 6th", async () => {
    const h = hash();
    const phones = Array.from({ length: 6 }, () => hash());
    for (const p of phones) for (let i = 0; i < 5; i++) expect(await rate("order_rate", h, p)).toBe(false);
    expect(await rate("order_rate", h, phones[0])).toBe(true);
  });

  test("a script that drops its key each time is held by the address, at the 31st order", async () => {
    const h = hash();
    for (let i = 0; i < 30; i++) expect(await rate("order_rate", h, hash())).toBe(false);
    expect(await rate("order_rate", h, hash())).toBe(true);
    // another address is not affected
    expect(await rate("order_rate", hash(), hash())).toBe(false);
  });

  test("leads: the 11th from one phone is refused, the 61st from one address too", async () => {
    const h = hash();
    const p = hash();
    for (let i = 0; i < 10; i++) expect(await rate("lead_rate", h, p)).toBe(false);
    expect(await rate("lead_rate", h, p)).toBe(true);
    const h2 = hash();
    for (let i = 0; i < 60; i++) expect(await rate("lead_rate", h2, hash())).toBe(false);
    expect(await rate("lead_rate", h2, hash())).toBe(true);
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