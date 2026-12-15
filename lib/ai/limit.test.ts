import { afterEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabase/service", () => ({ supabaseService: () => ({ rpc }) }));

import { allowShared } from "./limit";

let n = 0;
const req = () => new Headers({ "x-forwarded-for": `10.0.0.${++n}` });
const withDb = () => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://db.test"); vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "k"); };

describe("allowShared (CON-205)", () => {
  afterEach(() => { vi.unstubAllEnvs(); rpc.mockReset(); });

  it("uses only the memory count without a database", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const h = req();
    expect(await allowShared("vision", h, 2, 100)).toBe(true);
    expect(await allowShared("vision", h, 2, 100)).toBe(true);
    expect(await allowShared("vision", h, 2, 100)).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("checks the visitor then the whole site, with a hashed address", async () => {
    withDb(); rpc.mockResolvedValue({ data: true, error: null });
    expect(await allowShared("assistant", req(), 40, 1000)).toBe(true);
    const [[, mine], [, all]] = rpc.mock.calls;
    expect(mine.p_key).toMatch(/^ai:assistant:/);
    expect(mine.p_key).not.toContain("10.0.0.");
    expect(mine.p_max).toBe(40);
    expect(all).toEqual({ p_key: "ai:assistant:all", p_max: 1000, p_window: "1 hour" });
  });

  it("refuses when the shared count for this visitor is used up (another instance served them)", async () => {
    withDb(); rpc.mockResolvedValueOnce({ data: false, error: null });
    expect(await allowShared("assistant", req(), 40, 1000)).toBe(false);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("refuses when the site-wide cap is reached", async () => {
    withDb(); rpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: false, error: null });
    expect(await allowShared("vision", req(), 15, 200)).toBe(false);
  });

  it("refuses and logs when the database fails", async () => {
    withDb(); rpc.mockResolvedValue({ data: null, error: { message: "timeout" } });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await allowShared("vision", req(), 15, 200)).toBe(false);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
