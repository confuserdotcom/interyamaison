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
import { createInvite, createProfile, setLoginBlocked, teamLogins } from "./team";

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
