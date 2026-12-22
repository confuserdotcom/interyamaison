import { describe, expect, test } from "vitest";
import { anon, service } from "./clients";

// CON-402: quote requests count the browser (submit_request's own 5 an hour, on "dev:<hash>"),
// the address (request_rate, 30 an hour) and the whole site (request_rate, 500 an hour)
const tag = () => `test-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const gate = async (addr: string) => (await service().rpc("request_rate", { p_ip_hash: addr })).error?.message === "rate_limited";
const send = async (addr: string, device: string, n: number) => {
  if (await gate(addr)) return "limited";
  const { error } = await service().rpc("submit_request", { p: { name: `Rate test ${n}`, phone: `+2126${String(10000000 + n).slice(-8)}`, message: "test", lang: "fr", source: "contact", ip_hash: `dev:${device}` } });
  return error ? (error.message === "rate_limited" ? "limited" : error.message) : "ok";
};

describe("quote request limits (CON-402)", () => {
  test("six phones on one address can each send five; the sixth from one phone is refused", async () => {
    const addr = tag();
    const phones = Array.from({ length: 6 }, () => tag());
    let n = 0;
    for (const p of phones) for (let i = 0; i < 5; i++) expect(await send(addr, p, ++n)).toBe("ok");
    expect(await send(addr, phones[0], ++n)).toBe("limited");
    // clean up the rows this test made
    const { data } = await service().from("clients").select("id").like("name", "Rate test %");
    const ids = (data ?? []).map((c) => c.id);
    await service().from("requests").delete().in("client_id", ids);
    await service().from("clients").delete().in("id", ids);
  });

  test("a script that drops its key is held by the address at the 31st", async () => {
    const addr = tag();
    for (let i = 0; i < 30; i++) expect(await gate(addr)).toBe(false);
    expect(await gate(addr)).toBe(true);
  });

  test("visitors cannot call request_rate", async () => {
    expect((await anon().rpc("request_rate", { p_ip_hash: tag() })).error?.code).toBe("42501");
  });
});
