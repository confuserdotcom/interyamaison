import { afterEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabase/service", () => ({ supabaseService: () => ({ rpc }) }));
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n)! } : undefined), set: (n: string, v: string) => jar.set(n, v) }),
}));

import { overLimit, rateVerdict, requestLimitKey } from "./rate";

describe("rateVerdict (CON-211)", () => {
  it("lets a clean answer through", () => expect(rateVerdict(null)).toBe("allowed"));
  it("holds a caller over the limit", () => expect(rateVerdict({ message: "rate_limited" })).toBe("limited"));
  it("holds the caller when the check itself fails", () => expect(rateVerdict({ message: "connection timeout" })).toBe("limited"));
});

describe("overLimit", () => {
  afterEach(() => { vi.unstubAllEnvs(); rpc.mockReset(); jar.clear(); });
  const withDb = () => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://db.test"); vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "k"); };

  it("allows when no database is configured (local dev)", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    expect(await overLimit("order_rate", "1.2.3.4")).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("allows on a clean answer, with a hashed address", async () => {
    withDb(); rpc.mockResolvedValue({ error: null });
    expect(await overLimit("lead_rate", "1.2.3.4, 10.0.0.1")).toBe(false);
    const arg = rpc.mock.calls[0][1].p_ip_hash as string;
    expect(arg).not.toContain("1.2.3.4");
  });
  it("counts the browser's key, hashed, and keeps it for the next try (CON-394)", async () => {
    withDb(); rpc.mockResolvedValue({ error: null });
    await overLimit("order_rate", "1.2.3.4");
    await overLimit("order_rate", "1.2.3.4");
    const key = jar.get("iy_dev")!;
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    const [a, b] = rpc.mock.calls.map((c) => c[1].p_device as string);
    expect(a).toBe(b);
    expect(a).not.toContain(key);
  });
  it("asks again by address only when the database has no p_device yet", async () => {
    withDb();
    rpc.mockResolvedValueOnce({ error: { code: "PGRST202", message: "Could not find the function" } }).mockResolvedValueOnce({ error: null });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await overLimit("order_rate", "1.2.3.4")).toBe(false);
    expect(rpc.mock.calls[1][1]).not.toHaveProperty("p_device");
    warn.mockRestore();
  });
  it("refuses over the limit", async () => {
    withDb(); rpc.mockResolvedValue({ error: { message: "rate_limited" } });
    expect(await overLimit("order_rate", null)).toBe(true);
  });
  it("refuses and logs when the database errors", async () => {
    withDb(); rpc.mockResolvedValue({ error: { message: "boom" } });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await overLimit("order_rate", null)).toBe(true);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
  it("refuses when the call throws (network)", async () => {
    withDb(); rpc.mockRejectedValue(new Error("fetch failed"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await overLimit("lead_rate", null)).toBe(true);
    log.mockRestore();
  });
});

describe("requestLimitKey (CON-402)", () => {
  it("counts the browser once the database checks the address on its own", () => {
    expect(requestLimitKey("ok", "addr", "dev1")).toBe("dev:dev1");
  });
  it("keeps the address on a database without request_rate", () => {
    expect(requestLimitKey("absent", "addr", "dev1")).toBe("addr");
    expect(requestLimitKey("absent", null, "dev1")).toBeNull();
  });
});
