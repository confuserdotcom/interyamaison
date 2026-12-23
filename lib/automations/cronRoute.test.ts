// Who may wake /api/cron (CON-433, ADR 0038): a valid ticket or the secret, and nothing else.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ claim: vi.fn(), start: vi.fn(), end: vi.fn(), runNow: vi.fn() }));
vi.mock("@/lib/server/privileged/cron", () => ({ claimCronTicket: m.claim, startCronRun: m.start, endCronRun: m.end }));
vi.mock("@/lib/automations/db", () => ({ runNow: m.runNow }));
vi.mock("@/lib/ai/jobs", () => ({ drainJobs: async () => ({ ran: 0 }) }));
vi.mock("@/lib/assistant/watch", () => ({ watchCost: async () => null }));
vi.mock("@/lib/push/server", () => ({ notifyNow: vi.fn() }));
vi.mock("@/lib/server/privileged/assistantCost", () => ({ assistantCostNow: vi.fn() }));
vi.mock("@/lib/server/privileged/automations", () => ({ claimAutomation: vi.fn(), finishAutomation: vi.fn() }));
vi.mock("@/lib/server/privileged/demo", () => ({ endExpiredDemo: async () => 0 }));
vi.mock("@/lib/server/privileged/cardPayments", () => ({ shopCardShort: async () => [] }));
vi.mock("@/lib/server/privileged/orphans", () => ({ sweepOrphans: async () => ({ removed: 0 }) }));
vi.mock("@/lib/server/privileged/promotions", () => ({ promotionDatesBetween: async () => [] }));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));

import { GET } from "@/app/api/cron/route";

const SECRET = "s".repeat(32), T = "ab".repeat(32);
const call = (auth?: string) => GET(new Request("http://site.test/api/cron", { headers: auth ? { Authorization: auth } : {} }));

describe("/api/cron", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", SECRET);
    m.claim.mockReset().mockResolvedValue(false);
    m.start.mockReset().mockResolvedValue(7);
    m.end.mockReset().mockResolvedValue(undefined);
    m.runNow.mockReset().mockResolvedValue({});
  });
  afterEach(() => vi.unstubAllEnvs());

  it("runs with the secret, without asking about tickets", async () => {
    expect((await call(`Bearer ${SECRET}`)).status).toBe(200);
    expect(m.claim).not.toHaveBeenCalled();
    expect(m.start).toHaveBeenCalledWith("secret");
    expect(m.end).toHaveBeenCalledWith(7, true);
  });

  it("runs with a ticket the database accepts", async () => {
    m.claim.mockResolvedValue(true);
    expect((await call(`Ticket ${T}`)).status).toBe(200);
    expect(m.claim).toHaveBeenCalledWith(T);
    expect(m.start).toHaveBeenCalledWith("ticket");
  });

  it.each([undefined, "Bearer wrong", `Bearer ${T}`, `Ticket ${T}`, `Ticket ${SECRET}`, "Ticket", SECRET])("refuses %j: 401, and nothing runs", async (auth) => {
    const r = await call(auth);
    expect(r.status).toBe(401);
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(m.start).not.toHaveBeenCalled();
    expect(m.runNow).not.toHaveBeenCalled();
  });

  it("without CRON_SECRET answers 503, except to a valid ticket", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call()).status).toBe(503);
    expect((await call("Bearer ")).status).toBe(503);
    expect((await call(`Ticket ${T}`)).status).toBe(503);
    expect(m.runNow).not.toHaveBeenCalled();
    m.claim.mockResolvedValue(true);
    expect((await call(`Ticket ${T}`)).status).toBe(200);
  });

  it("writes down a run that failed, whether it says so or throws", async () => {
    m.runNow.mockResolvedValue({ error: "down" });
    expect((await call(`Bearer ${SECRET}`)).status).toBe(500);
    expect(m.end).toHaveBeenLastCalledWith(7, false);
    m.end.mockClear();
    m.runNow.mockRejectedValue(new Error("boom"));
    await expect(call(`Bearer ${SECRET}`)).rejects.toThrow("boom");
    expect(m.end).toHaveBeenCalledWith(7, false);
  });

  it("runs even when the run cannot be written down", async () => {
    m.start.mockResolvedValue(null);
    expect((await call(`Bearer ${SECRET}`)).status).toBe(200);
    expect(m.runNow).toHaveBeenCalledOnce();
  });
});
