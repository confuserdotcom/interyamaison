import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeCtx } from "@/tests/commands/fakeCtx";

const svc = vi.hoisted(() => ({ visitMail: vi.fn(async () => {}) }));
vi.mock("@/lib/visits/send", () => ({ sendVisitEmail: svc.visitMail }));

const { execute } = await import("../execute");
const { openCase, saveCase } = await import("./cases");
const { decideReview } = await import("../reviews/reviews");
const { markReminderSent } = await import("../reminders/markReminderSent");
const { decideReceipt, recordShopPayment, saveShopOrder } = await import("../shop/orders");
const { saveVisit } = await import("../visits/visits");

const ID = "77777777-7777-4777-8777-777777777777";

beforeEach(() => svc.visitMail.mockClear());

describe("aftersales.open and aftersales.save", () => {
  it("opens a case and gives its number", async () => {
    const f = fakeCtx({ answers: [{ data: { number: "SAV-0003" } }] });
    expect(await execute(openCase, { order: ID, kind: "glass", description: " fêlure " }, f.ctx)).toEqual({ ok: true, value: { number: "SAV-0003" } });
    expect(f.queries[0].calls[0]).toEqual(["insert", [{ order_id: ID, kind: "glass", description: "fêlure" }]]);
  });

  it("says a case opens only after delivery", async () => {
    expect(await execute(openCase, { order: ID, kind: "glass", description: "x" }, fakeCtx({ answers: [{ error: { message: "not_delivered" } }] }).ctx)).toMatchObject({ ok: false, invalid: expect.stringContaining("pas encore été livrée") });
  });

  it("needs what was done before it is settled, and a cost that is an amount", async () => {
    const base = { id: ID, version: 1, kind: "led" as const, description: "LED", resolution: "", cost: "" };
    expect(await execute(saveCase, { ...base, status: "resolved" }, fakeCtx().ctx)).toMatchObject({ ok: false, fields: { resolution: expect.any(String) } });
    expect(await execute(saveCase, { ...base, status: "open", cost: "cher" }, fakeCtx().ctx)).toMatchObject({ ok: false, fields: { cost: expect.any(String) } });
    const f = fakeCtx({ answers: [{ data: [{ number: "SAV-0003" }] }] });
    expect(await execute(saveCase, { ...base, status: "resolved", resolution: "changée", cost: "350,50" }, f.ctx)).toEqual({ ok: true, value: { number: "SAV-0003", status: "resolved" } });
    expect(f.queries[0].calls[0]).toEqual(["update", [expect.objectContaining({ cost_c: 35050, resolution: "changée" })]]);
  });
});

describe("reviews.decide and reminders.mark_sent", () => {
  it("publishes a review and refreshes the site's reviews", async () => {
    const f = fakeCtx({ answers: [{ data: [{ id: ID }] }] });
    expect(await execute(decideReview, { id: ID, version: 2, act: "approve" }, f.ctx)).toEqual({ ok: true, value: { act: "approve", replied: false } });
    expect(f.refreshed).toContain("tag:reviews");
  });

  it("is a conflict when the review changed elsewhere, and refuses a too-long answer", async () => {
    expect(await execute(decideReview, { id: ID, version: 2, act: "hide" }, fakeCtx({ answers: [{ data: [] }] }).ctx)).toMatchObject({ ok: false, conflict: expect.any(String) });
    expect(await execute(decideReview, { id: ID, version: 2, act: "reply", reply: "x".repeat(1501) }, fakeCtx().ctx)).toMatchObject({ ok: false, fields: { reply: expect.any(String) } });
  });

  it("takes only a reminder it knows", async () => {
    expect(await execute(markReminderSent, { key: "nope", subject: "C-2026-0100" }, fakeCtx().ctx)).toMatchObject({ ok: false, malformed: expect.any(Array) });
  });
});

describe("shop orders", () => {
  it("saves a web order at the version read", async () => {
    expect(await execute(saveShopOrder, { ref: "INT-ABCDEF", version: 1, status: "confirmed", staffNote: "" }, fakeCtx({ answers: [{ data: null }] }).ctx)).toMatchObject({ ok: false, conflict: expect.any(String) });
  });

  it("takes web payments in whole dirhams", async () => {
    expect(await execute(recordShopPayment, { ref: "INT-ABCDEF", method: "cash", amount: "1 200,50", receivedOn: "2026-12-20" }, fakeCtx().ctx)).toMatchObject({ ok: false, fields: { amount: expect.any(String) } });
  });

  it("refuses a receipt only with the reason the client will read", async () => {
    expect(await execute(decideReceipt, { id: ID, act: "refuse", reason: " " }, fakeCtx().ctx)).toMatchObject({ ok: false, fields: { reason: expect.any(String) } });
    const f = fakeCtx({ answers: [{}] });
    expect(await execute(decideReceipt, { id: ID, act: "confirm", amount: "800", receivedOn: "2026-12-20" }, f.ctx)).toEqual({ ok: true, value: { act: "confirm", amount: 80000 } });
    expect(f.refreshed).toContain("path:/admin/commandes/[ref]:page");
  });
});

describe("visits.save", () => {
  it("tells the client of a new time after the answer, and not of a new note", async () => {
    const moved = fakeCtx({ answers: [{ data: { starts_at: "2030-01-14T09:00:00Z" } }, { data: ID }, { data: null }] });
    expect(await execute(saveVisit, { id: ID, version: 1, day: "2030-01-15", time: "10:00", minutes: 60 }, moved.ctx)).toEqual({ ok: true, value: { id: ID, told: "moved" } });
    await moved.later();
    expect(svc.visitMail).toHaveBeenCalledWith(ID, true);
  });

  it("checks the form before reading anything", async () => {
    const f = fakeCtx();
    expect(await execute(saveVisit, { id: ID, version: 1, day: "2030-01-15", time: "10:00", minutes: 7 }, f.ctx)).toEqual({ ok: false, invalid: "Choisissez une durée." });
    expect(f.queries).toHaveLength(0);
  });
});
