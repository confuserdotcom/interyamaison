import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeCtx } from "@/tests/commands/fakeCtx";

const svc = vi.hoisted(() => ({
  send: vi.fn(async () => ({ id: "msg-1" })),
  pdf: vi.fn(async () => ({ name: "Devis Q-0007.pdf", data: Buffer.from("pdf"), number: "Q-0007" })),
  stage: vi.fn(async () => {}),
  reserve: vi.fn(async () => {}),
}));
vi.mock("@/lib/integrations/email", () => ({ emailSender: () => ({ send: svc.send }) }));
vi.mock("@/lib/server/privileged/serviceLog", () => ({ logEmail: vi.fn() }));
vi.mock("@/lib/businessFacts", () => ({ getBusiness: async () => ({ email: "atelier@example.com" }) }));
vi.mock("@/lib/quotes/quoteFile", () => ({ quoteFile: svc.pdf }));
vi.mock("@/lib/track/send", () => ({ sendStageUpdate: svc.stage }));
vi.mock("@/lib/server/privileged/stock", () => ({ reserveByNumber: svc.reserve }));

const { execute } = await import("../execute");
const { createQuote } = await import("./createQuote");
const { saveQuoteDraft } = await import("./saveQuoteDraft");
const { emailQuote, markQuoteSent } = await import("./sendQuote");
const { acceptQuote, declineQuote, reviseQuote } = await import("./decideQuote");

const ID = "33333333-3333-4333-8333-333333333333";
const REQUEST = "11111111-1111-4111-8111-111111111111";
const CLIENT = "44444444-4444-4444-8444-444444444444";
const quote = { id: ID, number: "Q-0007", status: "draft", version: 3, updated_by: null, request_id: REQUEST, client_id: CLIENT, requests: { number: "D-0001" } };
const draft = { id: ID, version: 3, lines: [{ label: "Miroir rond", qty: "2", price: "1 200" }, { label: "" }], validUntil: "", leadTime: " 3 semaines ", depositPct: 50, note: "" };

beforeEach(() => { svc.send.mockClear(); svc.stage.mockClear(); svc.reserve.mockClear(); });

describe("quotes.create", () => {
  it("starts an empty draft from a client's card", async () => {
    const f = fakeCtx({ answers: [{ data: "Q-0008" }] });
    expect(await execute(createQuote, { clientId: CLIENT }, f.ctx)).toEqual({ ok: true, value: { number: "Q-0008" } });
    expect(f.queries[0].calls[0]).toEqual(["rpc", [{ p_client: CLIENT, p_request: null, p_lines: [] }]]);
  });

  it("needs a request or a client, and says when the request is gone", async () => {
    expect(await execute(createQuote, {}, fakeCtx().ctx)).toMatchObject({ ok: false, malformed: expect.any(Array) });
    expect(await execute(createQuote, { requestId: REQUEST }, fakeCtx({ answers: [{ data: null }] }).ctx)).toEqual({ ok: false, conflict: "Cette demande n'existe plus." });
  });
});

describe("quotes.save_draft", () => {
  it("drops empty rows, saves through save_quote and gives the sums and the new version", async () => {
    const f = fakeCtx({ answers: [{ data: quote }, { data: 4 }] });
    const o = await execute(saveQuoteDraft, draft, f.ctx);
    expect(o).toMatchObject({ ok: true, value: { version: 4, sums: expect.any(Object) } });
    const [, [args]] = f.queries[1].calls[0] as [string, [{ p_version: number; p: { lines: unknown[]; lead_time: string } }]];
    expect(args.p_version).toBe(3);
    expect(args.p.lines).toHaveLength(1);
    expect(args.p.lead_time).toBe("3 semaines");
  });

  it("names the wrong line, with its number as a value to fill", async () => {
    const f = fakeCtx({ answers: [{ data: quote }] });
    const o = await execute(saveQuoteDraft, { ...draft, lines: [{ label: "Miroir", price: "beaucoup" }] }, f.ctx);
    expect(o).toEqual({ ok: false, invalid: "Ligne {n} : le prix n'est pas un montant (par exemple 2 400 ou 2 400,50).", vars: { n: 1 }, fields: { "lines.1.price": expect.any(String) } });
    expect(f.queries).toHaveLength(1);
  });

  it("is a conflict naming who saved in between", async () => {
    const f = fakeCtx({ answers: [{ data: quote }, { error: { message: "stale" } }, { data: { updated_by: CLIENT } }, { data: { full_name: "Yasmine" } }] });
    expect(await execute(saveQuoteDraft, draft, f.ctx)).toEqual({ ok: false, conflict: "{who} vient de modifier ce devis. Rechargez la page, puis refaites votre changement.", vars: { who: "Yasmine" } });
  });

  it("is a conflict when the quote went out meanwhile, and refuses a bad date or deposit before reading", async () => {
    const f = fakeCtx({ answers: [{ data: quote }, { error: { message: "not_draft" } }] });
    expect(await execute(saveQuoteDraft, draft, f.ctx)).toMatchObject({ ok: false, conflict: expect.stringContaining("déjà été envoyé") });
    const g = fakeCtx();
    expect(await execute(saveQuoteDraft, { ...draft, validUntil: "demain", depositPct: 120 }, g.ctx)).toMatchObject({ ok: false, malformed: [expect.stringMatching(/^validUntil/), expect.stringMatching(/^depositPct/)] });
    expect(g.queries).toHaveLength(0);
  });
});

describe("quotes.mark_sent and quotes.email", () => {
  it("marks a quote sent by the channel the team used", async () => {
    const f = fakeCtx({ answers: [{ data: quote }, {}] });
    expect(await execute(markQuoteSent, { id: ID, version: 3, channel: "whatsapp" }, f.ctx)).toEqual({ ok: true, value: { number: "Q-0007" } });
    expect(f.queries[1].calls[0]).toEqual(["rpc", [{ p_id: ID, p_version: 3, p_channel: "whatsapp" }]]);
  });

  it("e-mails the PDF to the card's address, then marks it sent", async () => {
    const f = fakeCtx({ answers: [{ data: quote }, { data: { email: "salma@example.com" } }, {}] });
    expect(await execute(emailQuote, { id: ID, version: 3, subject: "Votre devis", body: "Bonjour" }, f.ctx)).toEqual({ ok: true, value: { to: "salma@example.com", number: "Q-0007" } });
    expect(svc.send).toHaveBeenCalledWith(expect.objectContaining({ to: "salma@example.com", attachments: [expect.objectContaining({ filename: "Devis Q-0007.pdf" })] }));
    expect(f.queries[2].calls[0]).toEqual(["rpc", [{ p_id: ID, p_version: 3, p_channel: "email" }]]);
  });

  it("never e-mails a quote the client already answered", async () => {
    const f = fakeCtx({ answers: [{ data: { ...quote, status: "accepted" } }, { data: { email: "salma@example.com" } }] });
    expect(await execute(emailQuote, { id: ID, version: 3, subject: "x", body: "y" }, f.ctx)).toMatchObject({ ok: false, invalid: expect.stringContaining("déjà été envoyé") });
    expect(svc.send).not.toHaveBeenCalled();
  });

  it("is ok with the reason when it left but could not be marked sent", async () => {
    const f = fakeCtx({ answers: [{ data: quote }, { data: { email: "salma@example.com" } }, { error: { message: "expired" } }] });
    expect(await execute(emailQuote, { id: ID, version: 3, subject: "x", body: "y" }, f.ctx)).toMatchObject({ ok: true, value: { unmarked: { text: expect.stringContaining("validité est passée") } } });
  });
});

describe("quotes.accept, decline, revise", () => {
  it("turns an accepted quote into an order, then tells the client and reserves the stock", async () => {
    const f = fakeCtx({ answers: [{ data: { ...quote, status: "sent" } }, { data: "C-0100" }] });
    expect(await execute(acceptQuote, { id: ID, version: 3 }, f.ctx)).toEqual({ ok: true, value: { order: "C-0100" } });
    expect(f.refreshed).toContain("path:/admin/orders");
    // nothing reaches the client before the answer has gone back
    expect(svc.stage).not.toHaveBeenCalled();
    await f.later();
    expect(svc.stage).toHaveBeenCalledWith("C-0100", "confirmed");
    expect(svc.reserve).toHaveBeenCalledWith("C-0100");
  });

  it("tells nobody when the database refuses", async () => {
    const f = fakeCtx({ answers: [{ data: quote }, { error: { message: "not_sent" } }] });
    expect(await execute(acceptQuote, { id: ID, version: 3 }, f.ctx)).toEqual({ ok: false, invalid: "Ce devis n'est pas en attente de réponse du client." });
    expect(f.deferred).toHaveLength(0);
  });

  it("declines with the reason, and revises into a new draft", async () => {
    const f = fakeCtx({ answers: [{ data: quote }, {}] });
    expect(await execute(declineQuote, { id: ID, reason: " trop cher " }, f.ctx)).toEqual({ ok: true, value: { number: "Q-0007" } });
    expect(f.queries[1].calls[0]).toEqual(["rpc", [{ p_id: ID, p_reason: "trop cher" }]]);
    expect(await execute(reviseQuote, { id: ID }, fakeCtx({ answers: [{ data: quote }, { data: "Q-0007-2" }] }).ctx)).toEqual({ ok: true, value: { number: "Q-0007-2" } });
  });
});
