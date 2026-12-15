import { afterEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabase/service", () => ({ supabaseService: () => ({ rpc }) }));

import { overLimit, rateVerdict } from "./rate";

describe("rateVerdict (CON-211)", () => {
  it("lets a clean answer through", () => expect(rateVerdict(null)).toBe("allowed"));
  it("holds a caller over the limit", () => expect(rateVerdict({ message: "rate_limited" })).toBe("limited"));
  it("holds the caller when the check itself fails", () => expect(rateVerdict({ message: "connection timeout" })).toBe("limited"));
});

describe("overLimit", () => {
  afterEach(() => { vi.unstubAllEnvs(); rpc.mockReset(); });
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
