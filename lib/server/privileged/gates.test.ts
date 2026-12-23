import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { service, requireCan } = vi.hoisted(() => ({ service: vi.fn(), requireCan: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({ supabaseService: service }));
vi.mock("@/lib/supabase/server", () => ({ supabaseServer: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireCan }));

import { signClientPhoto } from "./clientPhotos";
import { loadDemoWeek, removeDemoFiles } from "./demo";
import { putPublicPhoto, removePublicPhotos } from "./gallery";
import { quotePdfForLink } from "./linkedQuote";
import { promotionsByCode } from "./promotions";
import { codesSetUp, createInvite, createProfile, resetCode, setLoginBlocked, teamLogins } from "./team";

// CON-223: the gates that live inside a privileged function, not at its caller. A refused call
// must stop before the service-role client is even made.
describe("privileged functions that hold their own gate", () => {
  beforeEach(() => {
    service.mockReset();
    requireCan.mockReset().mockRejectedValue(new Error("refused"));
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://db.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "k");
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["createInvite", () => createInvite("a@b.ma", "A"), "users.manage"],
    ["createProfile", () => createProfile("id", "A", "staff" as never), "users.manage"],
    ["setLoginBlocked", () => setLoginBlocked("id", true), "users.manage"],
    ["teamLogins", () => teamLogins(), "users.manage"],
    ["codesSetUp", () => codesSetUp(["id"]), "users.manage"],
    ["resetCode", () => resetCode("id"), "users.manage"],
    ["loadDemoWeek", () => loadDemoWeek(), "practice.wipe"],
    ["removeDemoFiles", () => removeDemoFiles({ order_ids: ["x"], visit_ids: [] }), "practice.wipe"],
  ])("%s refuses a caller without the right", async (_name, call, cap) => {
    await expect(call()).rejects.toThrow("refused");
    expect(requireCan).toHaveBeenCalledWith(cap);
    expect(service).not.toHaveBeenCalled();
  });

  it("refuses a path, a name, a code or a token that is not one of ours", async () => {
    expect(await signClientPhoto("../work/orders/x.jpg", 60)).toBeNull();
    expect(await putPublicPhoto("../x.webp", Buffer.from(""))).toBe(false);
    await removePublicPhotos(["../x.webp"]);
    expect(await promotionsByCode("%", AbortSignal.timeout(1000))).toEqual([]);
    expect(await quotePdfForLink("abc")).toBeNull();
    expect(service).not.toHaveBeenCalled();
  });
});

// CON-324: the link of an invitation lasts 24 h, so the owner invites the same person again.
describe("createProfile", () => {
  const db = (had: object | null, failed: object | null = null) => {
    const done = { insert: vi.fn().mockResolvedValue({ error: failed }), update: vi.fn(() => ({ eq: vi.fn().mockResolvedValue({ error: failed }) })), deleteUser: vi.fn() };
    service.mockReset().mockReturnValue({
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: had, error: null }) }) }), insert: done.insert, update: done.update }),
      auth: { admin: { deleteUser: done.deleteUser } },
    });
    requireCan.mockReset().mockResolvedValue({ id: "owner-1", role: "owner" });
    return done;
  };

  it("keeps the login and profile of someone invited again, with the new name and role", async () => {
    const d = db({ id: "u1" });
    expect(await createProfile("u1", "Hicham", "artisan")).toBe(true);
    expect(d.update).toHaveBeenCalledWith({ full_name: "Hicham", role: "artisan" });
    expect(d.insert).not.toHaveBeenCalled();
    const e = db({ id: "u1" }, { message: "no" });
    expect(await createProfile("u1", "Hicham", "artisan")).toBe(false);
    expect(e.deleteUser).not.toHaveBeenCalled();
  });

  it("removes a new login whose profile could not be made", async () => {
    const d = db(null, { message: "no" });
    expect(await createProfile("u1", "Hicham", "artisan")).toBe(false);
    expect(d.deleteUser).toHaveBeenCalledWith("u1");
  });
});

// CON-312: a lost phone. Every authenticator goes, and the history says who removed which.
describe("resetCode", () => {
  beforeEach(() => {
    service.mockReset();
    requireCan.mockReset().mockResolvedValue({ id: "owner-1", role: "owner" });
  });

  it("removes every factor of the login and writes who did it to the history", async () => {
    const deleteFactor = vi.fn().mockResolvedValue({ error: null });
    const insert = vi.fn().mockResolvedValue({ error: null });
    const factors = [
      { id: "f1", factor_type: "totp", status: "verified", created_at: "2026-12-01T10:00:00Z" },
      { id: "f2", factor_type: "totp", status: "unverified", created_at: "2026-12-02T10:00:00Z" },
    ];
    service.mockReturnValue({
      auth: { admin: { mfa: { listFactors: vi.fn().mockResolvedValue({ data: { factors }, error: null }), deleteFactor } } },
      from: vi.fn(() => ({ insert })),
    });
    expect(await resetCode("person-1")).toBe(2);
    expect(deleteFactor.mock.calls.map(([a]) => a)).toEqual([{ userId: "person-1", id: "f1" }, { userId: "person-1", id: "f2" }]);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({
      actor: "owner-1", table_name: "auth.mfa_factors", row_id: "person-1", action: "delete",
      before: { factors: [expect.objectContaining({ id: "f1", status: "verified" }), expect.objectContaining({ id: "f2", status: "unverified" })] },
    }));
  });

  it("stops and says so when a factor cannot be removed, and writes nothing", async () => {
    const insert = vi.fn();
    service.mockReturnValue({
      auth: { admin: { mfa: {
        listFactors: vi.fn().mockResolvedValue({ data: { factors: [{ id: "f1", factor_type: "totp", status: "verified", created_at: "x" }] }, error: null }),
        deleteFactor: vi.fn().mockResolvedValue({ error: { message: "down" } }),
      } } },
      from: vi.fn(() => ({ insert })),
    });
    expect(await resetCode("person-1")).toBeNull();
    expect(insert).not.toHaveBeenCalled();
  });
});

