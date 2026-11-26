import { describe, expect, test, vi } from "vitest";
import { fakePush } from "@/lib/integrations/push";
import { notify } from "./notify";

const sub = (endpoint: string, id = endpoint) => ({ id, user_id: "u", endpoint, p256dh: "k", auth: "a" });
const p = { title: "t", body: "b", url: "/admin" };

describe("notify", () => {
  test("sends to each recipient and reports each result", async () => {
    const push = fakePush({ "https://x/dead": "gone", "https://x/bad": "failed" });
    const result = vi.fn(async () => {}), log = vi.fn(async () => {});
    const db = { recipients: vi.fn(async () => [sub("https://x/a"), sub("https://x/dead"), sub("https://x/bad")]), result, log };
    expect(await notify("new_request", p, { push, db }, "u1")).toEqual({ sent: 1, gone: 1, failed: 1 });
    expect(db.recipients).toHaveBeenCalledWith("new_request", "u1");
    expect(result.mock.calls).toEqual([["https://x/a", "ok"], ["https://x/dead", "gone"], ["https://x/bad", "failed"]]);
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ kind: "new_request", ok: false, detail: { sent: "1", gone: "1", failed: "1" } }));
  });
  test("no keys, no recipients, or a broken database: nothing thrown", async () => {
    const db = { recipients: vi.fn(async () => { throw new Error("down"); }), result: vi.fn(), log: vi.fn(async () => {}) };
    expect(await notify("new_request", p, { push: null, db })).toEqual({ sent: 0, gone: 0, failed: 0 });
    expect(await notify("new_request", p, { push: fakePush(), db })).toEqual({ sent: 0, gone: 0, failed: 0 });
    const none = { recipients: vi.fn(async () => []), result: vi.fn(), log: vi.fn(async () => {}) };
    expect(await notify("new_request", p, { push: fakePush(), db: none })).toEqual({ sent: 0, gone: 0, failed: 0 });
    expect(none.log).not.toHaveBeenCalled();
  });
});
