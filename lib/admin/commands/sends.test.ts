import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeCtx } from "@/tests/commands/fakeCtx";

// every way the admin reaches a client, replaced by a spy: a preview must call none of them
const sent = vi.hoisted(() => ({ email: vi.fn(), whatsapp: vi.fn() }));
vi.mock("@/lib/integrations/email", () => ({ emailSender: () => ({ send: sent.email }) }));
vi.mock("@/lib/whatsapp/send", () => ({ sendWhatsApp: sent.whatsapp }));
vi.mock("@/lib/server/privileged/serviceLog", () => ({ logEmail: vi.fn() }));
vi.mock("@/lib/track/send", () => ({ sendStageUpdate: sent.whatsapp }));
vi.mock("@/lib/server/privileged/stock", () => ({ reserveByNumber: vi.fn() }));
vi.mock("@/lib/quotes/quoteFile", () => ({ quoteFile: vi.fn() }));
vi.mock("@/lib/businessFacts", () => ({ getBusiness: async () => ({ email: "atelier@example.com" }) }));

const { COMMANDS } = await import("./registry");
const { previewOf } = await import("./execute");

const REQUEST = "11111111-1111-4111-8111-111111111111";
const request = { id: REQUEST, number: "D-0001", status: "new", assigned_to: null, lang: "fr", clients: { email: "client@example.com", name: "Salma", phone: "+212600000000" } };

/** a valid input for each command that sends, and what the database answers while it is previewed */
const QUOTE = "33333333-3333-4333-8333-333333333333";
const quote = { id: QUOTE, number: "Q-0007", status: "sent", version: 3, updated_by: null, request_id: REQUEST, client_id: "44444444-4444-4444-8444-444444444444", requests: { number: "D-0001" } };

const ORDER = "55555555-5555-4555-8555-555555555555";
const order = { id: ORDER, number: "C-0100", status: "making", due_on: null, version: 2, client_id: quote.client_id, updated_by: null };

const SAMPLES: Record<string, { input: unknown; answers: { data?: unknown }[] }> = {
  "requests.send_email": { input: { id: REQUEST, subject: "Votre miroir", body: "Bonjour Salma" }, answers: [{ data: request }] },
  "requests.reply_whatsapp": { input: { id: REQUEST, text: "Bonjour Salma" }, answers: [{ data: request }] },
  "quotes.email": { input: { id: QUOTE, version: 3, subject: "Votre devis", body: "Bonjour Salma" }, answers: [{ data: quote }, { data: { email: "client@example.com" } }] },
  "quotes.accept": { input: { id: QUOTE, version: 3 }, answers: [{ data: quote }] },
  "orders.tick_step": { input: { step: ORDER, done: true }, answers: [{ data: { step: "cut", done_at: null, orders: { number: "C-0100", status: "making" } } }] },
  "invoices.email": { input: { number: "F-2026-0001", subject: "Votre facture", body: "Bonjour" }, answers: [{ data: { id: ORDER, order_id: ORDER, orders: { number: "C-0100", clients: { email: "client@example.com" } } } }] },
  "visits.save": { input: { id: ORDER, version: 1, day: "2030-01-15", time: "10:00", minutes: 60 }, answers: [{ data: { starts_at: "2030-01-14T09:00:00Z" } }] },
  "orders.move_step": { input: { id: ORDER, version: 2, status: "ready" }, answers: [{ data: order }] },
  "production.advance": { input: { cards: [{ id: ORDER, version: 2, from: "confirmed" }] }, answers: [{ data: { ...order, status: "confirmed" } }] },
  "deliveries.move": { input: { id: ORDER, to: "out" }, answers: [{ data: { status: "planned", mode: "van", cod_c: 0, orders: { number: "C-0100", status: "ready" } } }] },
};

const SENDS = COMMANDS.filter((c) => c.sends);

describe("commands that send to a client (CON-330)", () => {
  beforeEach(() => { sent.email.mockReset(); sent.whatsapp.mockReset(); });

  it("each has a sample here, so a new one is held to the same test", () => {
    expect(SENDS.map((c) => c.name).sort()).toEqual(Object.keys(SAMPLES).sort());
  });

  it.each(SENDS.map((c) => [c.name, c] as const))("%s: its preview shows what would go out and sends nothing", async (name, c) => {
    const s = SAMPLES[name];
    const f = fakeCtx({ answers: s.answers });
    const o = await previewOf(c, s.input, f.ctx);
    expect(o.ok).toBe(true);
    expect(sent.email).not.toHaveBeenCalled();
    expect(sent.whatsapp).not.toHaveBeenCalled();
    // and it wrote nothing: every query it made was a read
    for (const q of f.queries) for (const [m] of q.calls) expect(["insert", "update", "upsert", "delete", "rpc"]).not.toContain(m);
  });
});
