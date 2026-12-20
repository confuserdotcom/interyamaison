import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeCtx } from "@/tests/commands/fakeCtx";

const svc = vi.hoisted(() => ({
  stage: vi.fn(async () => {}),
  cmi: true,
  send: vi.fn(async () => ({ id: "msg-1" })),
  pdf: vi.fn(async () => ({ name: "F-2026-0001.pdf", data: Buffer.from("pdf"), number: "F-2026-0001" })),
  putCopy: vi.fn(async () => ({ path: "gallery/x.jpg", width: 1200, height: 900 })),
  remove: vi.fn(async () => {}),
}));
vi.mock("@/lib/track/send", () => ({ sendStageUpdate: svc.stage }));
vi.mock("@/lib/payments/cmi", () => ({ cmiConfig: () => (svc.cmi ? {} : null) }));
vi.mock("@/lib/integrations/email", () => ({ emailSender: () => ({ send: svc.send }) }));
vi.mock("@/lib/invoices/file", () => ({ INVOICE_NUMBER: /^(F|AV)-\d{4}-\d{4,}$/, invoiceFile: svc.pdf }));
vi.mock("@/lib/server/privileged/serviceLog", () => ({ logEmail: vi.fn() }));
vi.mock("@/lib/businessFacts", () => ({ getBusiness: async () => ({ email: "atelier@example.com" }) }));
vi.mock("@/lib/gallery/publish", () => ({ putCopy: svc.putCopy }));
vi.mock("@/lib/server/privileged/gallery", () => ({ removePublicPhotos: svc.remove }));

const { execute } = await import("../execute");
const { addOrderNote, cancelOrder, changeOrderPrice, moveOrderStep, setOrderDue } = await import("./order");
const { createPayLink, recordPayment } = await import("./payments");
const { tickStep } = await import("./workshop");
const { publishGalleryPhoto } = await import("./gallery");
const { emailInvoice, issueInvoice } = await import("./invoices");
const { planDeliveries } = await import("./planDeliveries");

const ID = "55555555-5555-4555-8555-555555555555";
const order = { id: ID, number: "C-2026-0100", status: "making", due_on: null, version: 2, client_id: "44444444-4444-4444-8444-444444444444", updated_by: null };

beforeEach(() => { svc.stage.mockClear(); svc.send.mockClear(); svc.putCopy.mockClear(); svc.remove.mockClear(); svc.cmi = true; });

describe("orders.move_step", () => {
  it("moves the order at the version read, and tells the client of a new stage after the answer", async () => {
    const f = fakeCtx({ answers: [{ data: order }, { data: [{ id: ID }] }] });
    expect(await execute(moveOrderStep, { id: ID, version: 2, status: "ready" }, f.ctx)).toEqual({ ok: true, value: { number: "C-2026-0100", status: "ready", told: "ready" } });
    expect(svc.stage).not.toHaveBeenCalled();
    await f.later();
    expect(svc.stage).toHaveBeenCalledWith("C-2026-0100", "ready");
  });

  it("tells nobody of delivered then done, one stage for the client", async () => {
    const f = fakeCtx({ answers: [{ data: { ...order, status: "delivered" } }, { data: [{ id: ID }] }] });
    expect(await execute(moveOrderStep, { id: ID, version: 2, status: "done" }, f.ctx)).toMatchObject({ ok: true, value: { told: null } });
    expect(f.deferred).toHaveLength(0);
  });

  it("never overwrites someone else's change: the conflict names them and the page is refreshed", async () => {
    const f = fakeCtx({ answers: [{ data: { ...order, version: 3 } }, { data: { updated_by: ID } }, { data: { full_name: "Yasmine" } }] });
    expect(await execute(moveOrderStep, { id: ID, version: 2, status: "ready" }, f.ctx)).toMatchObject({ ok: false, vars: { who: "Yasmine" } });
    expect(f.refreshed).toContain("path:/admin/orders/C-2026-0100");
  });

  it("refuses a cancelled order and an unknown step", async () => {
    expect(await execute(moveOrderStep, { id: ID, version: 2, status: "ready" }, fakeCtx({ answers: [{ data: { ...order, status: "cancelled" } }] }).ctx)).toMatchObject({ ok: false, invalid: "Cette commande est annulée." });
    expect(await execute(moveOrderStep, { id: ID, version: 2, status: "flying" }, fakeCtx().ctx)).toMatchObject({ ok: false, malformed: expect.any(Array) });
  });
});

describe("orders: due date, price, cancel, note", () => {
  it("saves or clears the promised date", async () => {
    const f = fakeCtx({ answers: [{ data: order }, { data: [{ id: ID }] }] });
    expect((await execute(setOrderDue, { id: ID, due: "" }, f.ctx)).ok).toBe(true);
    expect(f.queries[1].calls[0]).toEqual(["update", [{ due_on: null }]]);
  });

  it("changes the price in centimes from what was typed, and says why the database refused", async () => {
    const f = fakeCtx({ answers: [{ data: order }, {}] });
    expect(await execute(changeOrderPrice, { id: ID, version: 2, amount: "2 400,50", reason: "verre" }, f.ctx)).toEqual({ ok: true, value: { number: "C-2026-0100", amount: 240050 } });
    const g = fakeCtx({ answers: [{ data: order }, { error: { message: "below_paid", details: "100000" } }] });
    expect(await execute(changeOrderPrice, { id: ID, version: 2, amount: "500", reason: "" }, g.ctx)).toMatchObject({ ok: false, invalid: "Le prix ne peut pas être plus bas que ce qui est déjà payé ({amount}).", vars: { amount: expect.any(String) } });
    expect(await execute(changeOrderPrice, { id: ID, version: 2, amount: "beaucoup", reason: "" }, fakeCtx().ctx)).toMatchObject({ ok: false, fields: { amount: expect.any(String) } });
  });

  it("cancels with what becomes of the deposit", async () => {
    const f = fakeCtx({ answers: [{ data: order }, {}] });
    expect((await execute(cancelOrder, { id: ID, version: 2, reason: "client parti", outcome: "refunded" }, f.ctx)).ok).toBe(true);
    expect(f.queries[1].calls[0]).toEqual(["rpc", [expect.objectContaining({ p_outcome: "refunded", p_reason: "client parti" })]]);
  });

  it("refuses an empty note", async () => {
    expect(await execute(addOrderNote, { id: ID, body: " " }, fakeCtx().ctx)).toMatchObject({ ok: false, invalid: "La note est vide." });
  });
});

describe("orders: payments", () => {
  it("records a payment, never a card one typed by hand, and needs payments.write", async () => {
    const f = fakeCtx({ answers: [{ data: order }, {}] });
    expect(await execute(recordPayment, { id: ID, kind: "deposit", method: "cash", amount: "1 200", receivedOn: "2026-12-20" }, f.ctx)).toEqual({ ok: true, value: { number: "C-2026-0100", amount: 120000, kind: "deposit", method: "cash" } });
    expect(await execute(recordPayment, { id: ID, kind: "deposit", method: "cmi", amount: "1 200", receivedOn: "2026-12-20" }, fakeCtx().ctx)).toMatchObject({ ok: false, malformed: [expect.stringMatching(/^method/)] });
    expect(await execute(recordPayment, { id: ID, kind: "deposit", method: "cash", amount: "1 200", receivedOn: "2026-12-20" }, fakeCtx({ role: "artisan" }).ctx)).toMatchObject({ ok: false, refused: expect.any(String) });
  });

  it("makes a card link only when card payment is set up", async () => {
    svc.cmi = false;
    expect(await execute(createPayLink, { id: ID, kind: "deposit", amount: "500" }, fakeCtx().ctx)).toMatchObject({ ok: false, invalid: expect.stringContaining("pas encore branché") });
    svc.cmi = true;
    const f = fakeCtx({ answers: [{ data: order }, { data: "tok123" }] });
    expect(await execute(createPayLink, { id: ID, kind: "deposit", amount: "500" }, f.ctx)).toMatchObject({ ok: true, value: { url: expect.stringMatching(/\/payer\/tok123$/), amount: 50000 } });
  });
});

describe("orders.tick_step", () => {
  it("tells the client only when the order moved on", async () => {
    const f = fakeCtx({ answers: [{ data: { number: "C-2026-0100", from: "making", to: "ready" } }] });
    expect(await execute(tickStep, { step: ID, done: true }, f.ctx)).toEqual({ ok: true, value: { number: "C-2026-0100", moved: "ready" } });
    await f.later();
    expect(svc.stage).toHaveBeenCalledWith("C-2026-0100", "ready");
    const g = fakeCtx({ answers: [{ data: { number: "C-2026-0100", from: "making", to: "making" } }] });
    expect(await execute(tickStep, { step: ID, done: true }, g.ctx)).toMatchObject({ value: { moved: null } });
    expect(g.deferred).toHaveLength(0);
  });
});

describe("orders.publish_photo", () => {
  it("needs the client's yes and a delivered order before anything is copied", async () => {
    const f = fakeCtx({ answers: [{ data: { id: ID, path: "orders/x.jpg", orders: { status: "delivered", gallery_ok: null } } }] });
    expect(await execute(publishGalleryPhoto, { photo: ID, captionFr: "", captionEn: "" }, f.ctx)).toEqual({ ok: false, invalid: "Le client n'a pas encore dit oui pour le site." });
    expect(svc.putCopy).not.toHaveBeenCalled();
  });

  it("takes the public copy away again when the database refuses", async () => {
    const f = fakeCtx({ answers: [{ data: { id: ID, path: "orders/x.jpg", orders: { status: "done", gallery_ok: true } } }, { error: { message: "already_published" } }] });
    expect(await execute(publishGalleryPhoto, { photo: ID, captionFr: "Miroir", captionEn: "Mirror" }, f.ctx)).toMatchObject({ ok: false, conflict: expect.any(String) });
    expect(svc.remove).toHaveBeenCalledWith(["gallery/x.jpg"]);
  });
});

describe("invoices", () => {
  it("checks the ICE before taking a number", async () => {
    const f = fakeCtx();
    expect(await execute(issueInvoice, { order: ID, name: "Salma", address: "Oujda", ice: "123" }, f.ctx)).toMatchObject({ ok: false, fields: { ice: expect.any(String) } });
    expect(f.queries).toHaveLength(0);
    const g = fakeCtx({ answers: [{ data: order }, { data: "F-2026-0001" }] });
    expect(await execute(issueInvoice, { order: ID, name: "Salma", address: "Oujda", ice: "001 234 567 000 089" }, g.ctx)).toEqual({ ok: true, value: { number: "F-2026-0001" } });
    expect(g.queries[1].calls[0]).toEqual(["rpc", [expect.objectContaining({ p_buyer: { name: "Salma", address: "Oujda", ice: "001234567000089" } })]]);
  });

  it("e-mails the PDF to the client's address and writes it in the order's history", async () => {
    const f = fakeCtx({ answers: [{ data: { id: ID, order_id: ID, orders: { number: "C-2026-0100", clients: { email: "salma@example.com" } } } }, {}] });
    expect(await execute(emailInvoice, { number: "F-2026-0001", subject: "Votre facture", body: "Bonjour" }, f.ctx)).toEqual({ ok: true, value: { number: "F-2026-0001", to: "salma@example.com" } });
    expect(svc.send).toHaveBeenCalledWith(expect.objectContaining({ to: "salma@example.com", attachments: [expect.objectContaining({ filename: "F-2026-0001.pdf" })] }));
  });
});

describe("orders.plan_deliveries", () => {
  it("plans the ready ones and names the others with their reason", async () => {
    const other = "66666666-6666-4666-8666-666666666666";
    const f = fakeCtx({ answers: [{ data: [{ id: ID, number: "C-2026-0100", status: "ready" }, { id: other, number: "C-2026-0101", status: "making" }] }, {}] });
    const o = await execute(planDeliveries, { ids: [ID, other], plannedOn: "2099-01-05", slot: "morning" }, f.ctx);
    expect(o).toEqual({ ok: true, value: { planned: 1, failed: [{ id: other, error: "Elle n'est plus « Prête »." }] } });
    expect(f.refreshed).toContain("path:/admin/deliveries");
  });

  it("refuses a day already past", async () => {
    expect(await execute(planDeliveries, { ids: [ID], plannedOn: "2000-01-01" }, fakeCtx().ctx)).toMatchObject({ ok: false, invalid: "Ce jour est déjà passé." });
  });
});
