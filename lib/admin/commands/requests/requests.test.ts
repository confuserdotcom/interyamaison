import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeCtx } from "@/tests/commands/fakeCtx";

const svc = vi.hoisted(() => ({
  send: vi.fn(async () => ({ id: "msg-1" })),
  sender: true,
  logEmail: vi.fn(async () => {}),
  whatsapp: vi.fn(async () => ({ sent: true })),
}));
vi.mock("@/lib/integrations/email", () => ({ emailSender: () => (svc.sender ? { send: svc.send } : null) }));
vi.mock("@/lib/server/privileged/serviceLog", () => ({ logEmail: svc.logEmail }));
vi.mock("@/lib/businessFacts", () => ({ getBusiness: async () => ({ email: "atelier@example.com", name: "Interya", city: "Oujda", hours: { fr: [] }, phones: [] }) }));
vi.mock("@/lib/whatsapp/send", () => ({ sendWhatsApp: svc.whatsapp }));
vi.mock("@/lib/ai/index", () => ({ textAI: () => null, AIError: class extends Error {} }));

const { execute } = await import("../execute");
const { addNote, logCall, logReply } = await import("./events");
const { sendEmail } = await import("./sendEmail");
const { replyWhatsApp } = await import("./replyWhatsApp");
const { setRequestField } = await import("./setField");
const { enterRequest } = await import("./enterRequest");
const { draftReply } = await import("./draftReply");
const { markLead } = await import("../leads/markLead");

const ID = "11111111-1111-4111-8111-111111111111";
const STAFF = "22222222-2222-4222-8222-222222222222";
const request = { id: ID, number: "D-0042", status: "new", assigned_to: null, lang: "fr", clients: { email: "salma@example.com", name: "Salma", phone: "+212600000000" } };
const PAGES = ["path:/admin/requests/D-0042", "path:/admin/requests", "path:/admin"];

beforeEach(() => { svc.send.mockClear(); svc.logEmail.mockClear(); svc.whatsapp.mockClear(); svc.sender = true; });

describe("requests.log_reply, log_call, add_note", () => {
  it("logs a reply sent from the team's own phone", async () => {
    const f = fakeCtx({ answers: [{ data: request }, {}] });
    expect(await execute(logReply, { id: ID, kind: "whatsapp" }, f.ctx)).toEqual({ ok: true, value: { number: "D-0042" } });
    expect(f.queries[1].calls[0]).toEqual(["insert", [{ request_id: ID, kind: "whatsapp" }]]);
    expect(f.refreshed).toEqual(PAGES);
  });

  it("refuses a kind of reply it does not know, before reading anything", async () => {
    const f = fakeCtx();
    expect(await execute(logReply, { id: ID, kind: "sms" }, f.ctx)).toMatchObject({ ok: false, malformed: ["kind: invalid_value"] });
    expect(f.queries).toHaveLength(0);
  });

  it("says the request is gone when RLS hides it", async () => {
    const f = fakeCtx({ answers: [{ data: null }] });
    expect(await execute(addNote, { id: ID, body: "Rappeler" }, f.ctx)).toEqual({ ok: false, conflict: "Cette demande n'existe plus." });
  });

  it("logs a call to return, at the time asked", async () => {
    const at = new Date(Date.now() + 86_400_000).toISOString();
    const f = fakeCtx({ answers: [{ data: request }, {}] });
    expect((await execute(logCall, { id: ID, outcome: "call_back", note: "  après 18 h ", remindAt: at }, f.ctx)).ok).toBe(true);
    expect(f.queries[1].calls[0]).toEqual(["insert", [{ request_id: ID, kind: "call", outcome: "call_back", body: "après 18 h", remind_at: at }]]);
  });

  it("asks when to call back, and refuses a time already past", async () => {
    expect(await execute(logCall, { id: ID, outcome: "call_back" }, fakeCtx().ctx)).toMatchObject({ ok: false, invalid: "Indiquez quand rappeler." });
    const past = new Date(Date.now() - 3_600_000).toISOString();
    expect(await execute(logCall, { id: ID, outcome: "call_back", remindAt: past }, fakeCtx().ctx)).toMatchObject({ ok: false, invalid: "Le rappel doit être dans le futur." });
  });

  it("refuses an empty note, and says so when the database fails", async () => {
    expect(await execute(addNote, { id: ID, body: "   " }, fakeCtx().ctx)).toMatchObject({ ok: false, invalid: "La note est vide." });
    const f = fakeCtx({ answers: [{ data: request }, { error: { message: "boom" } }] });
    expect(await execute(addNote, { id: ID, body: "Rappeler" }, f.ctx)).toEqual({ ok: false, failed: "La note n'a pas été ajoutée. Réessayez." });
    expect(f.refreshed).toEqual([]);
  });

  it("is refused to a role without sales.write", async () => {
    expect(await execute(addNote, { id: ID, body: "x" }, fakeCtx({ role: null }).ctx)).toEqual({ ok: false, refused: "login" });
  });
});

describe("requests.send_email", () => {
  it("sends to the address on the client's card and writes it in the history", async () => {
    const f = fakeCtx({ answers: [{ data: request }, {}] });
    expect(await execute(sendEmail, { id: ID, subject: " Votre miroir ", body: "Bonjour" }, f.ctx)).toEqual({ ok: true, value: { to: "salma@example.com", number: "D-0042", unlogged: false } });
    expect(svc.send).toHaveBeenCalledWith(expect.objectContaining({ to: "salma@example.com", subject: "Votre miroir", replyTo: "atelier@example.com" }));
    expect(f.queries[1].calls[0]).toEqual(["insert", [{ request_id: ID, kind: "email", body: "Votre miroir\n\nBonjour" }]]);
  });

  it("never sends when there is no address, no message or no e-mail service", async () => {
    const noMail = { ...request, clients: { ...request.clients, email: null } };
    expect(await execute(sendEmail, { id: ID, subject: "x", body: "y" }, fakeCtx({ answers: [{ data: noMail }] }).ctx)).toMatchObject({ invalid: "Ce client n'a pas d'e-mail." });
    expect(await execute(sendEmail, { id: ID, subject: "", body: "y" }, fakeCtx().ctx)).toMatchObject({ invalid: "Écrivez un objet et un message." });
    svc.sender = false;
    expect(await execute(sendEmail, { id: ID, subject: "x", body: "y" }, fakeCtx({ answers: [{ data: request }] }).ctx)).toMatchObject({ invalid: "Les e-mails ne sont pas encore branchés sur ce site." });
    expect(svc.send).not.toHaveBeenCalled();
  });

  it("logs a failed send and says where the detail is", async () => {
    svc.send.mockRejectedValueOnce(new Error("smtp down"));
    const o = await execute(sendEmail, { id: ID, subject: "x", body: "y" }, fakeCtx({ answers: [{ data: request }] }).ctx);
    expect(o).toEqual({ ok: false, failed: "L'e-mail n'est pas parti. Le détail est dans Réglages, Services externes." });
    expect(svc.logEmail).toHaveBeenCalledWith(expect.objectContaining({ ok: false }));
  });

  it("is ok but says so when the e-mail left and the history did not take it, so nobody sends it twice", async () => {
    const f = fakeCtx({ answers: [{ data: request }, { error: { message: "boom" } }] });
    expect(await execute(sendEmail, { id: ID, subject: "x", body: "y" }, f.ctx)).toEqual({ ok: true, value: { to: "salma@example.com", number: "D-0042", unlogged: true } });
  });
});

describe("requests.reply_whatsapp", () => {
  it("sends through the API as the person, on the request", async () => {
    const f = fakeCtx({ answers: [{ data: request }] });
    expect(await execute(replyWhatsApp, { id: ID, text: " Bonjour " }, f.ctx)).toEqual({ ok: true, value: { number: "D-0042" } });
    expect(svc.whatsapp).toHaveBeenCalledWith(expect.objectContaining({ phone: "+212600000000", text: "Bonjour", on: { request: ID }, by: f.ctx.staff!.id }));
  });

  it("says the free window is closed when WhatsApp did not send", async () => {
    svc.whatsapp.mockResolvedValueOnce({ sent: false });
    expect(await execute(replyWhatsApp, { id: ID, text: "Bonjour" }, fakeCtx({ answers: [{ data: request }] }).ctx)).toMatchObject({ ok: false, invalid: expect.stringContaining("Les 24 h sont passées") });
  });
});

describe("requests.set_field", () => {
  it("changes the status, or the person in charge, one at a time", async () => {
    const f = fakeCtx({ answers: [{ data: request }, { data: [{ id: ID }] }] });
    expect((await execute(setRequestField, { id: ID, status: "quoted" }, f.ctx)).ok).toBe(true);
    expect(f.queries[1].calls[0]).toEqual(["update", [{ status: "quoted" }]]);
    const g = fakeCtx({ answers: [{ data: request }, { data: [{ id: ID }] }] });
    expect((await execute(setRequestField, { id: ID, assignedTo: null }, g.ctx)).ok).toBe(true);
    expect(g.queries[1].calls[0]).toEqual(["update", [{ assigned_to: null }]]);
    const h = fakeCtx({ answers: [{ data: request }, { data: [{ id: ID }] }] });
    expect((await execute(setRequestField, { id: ID, assignedTo: STAFF }, h.ctx)).ok).toBe(true);
  });

  it("takes one field per call, and only a status it knows", async () => {
    expect(await execute(setRequestField, { id: ID }, fakeCtx().ctx)).toMatchObject({ ok: false, malformed: expect.any(Array) });
    expect(await execute(setRequestField, { id: ID, status: "quoted", assignedTo: null }, fakeCtx().ctx)).toMatchObject({ ok: false, malformed: expect.any(Array) });
    expect(await execute(setRequestField, { id: ID, status: "lost-ish" }, fakeCtx().ctx)).toMatchObject({ ok: false, malformed: expect.any(Array) });
  });

  it("says it did not save when no row changed", async () => {
    expect(await execute(setRequestField, { id: ID, status: "quoted" }, fakeCtx({ answers: [{ data: request }, { data: [] }] }).ctx)).toEqual({ ok: false, failed: "Le changement n'a pas été enregistré. Réessayez." });
  });
});

describe("requests.enter", () => {
  const ok = { name: "Salma", phone: "0600000000", message: "Un miroir rond", width: "80" };

  it("writes the request through the database function and gives its number", async () => {
    const f = fakeCtx({ answers: [{ data: [{ number: "D-0050" }] }] });
    expect(await execute(enterRequest, ok, f.ctx)).toEqual({ ok: true, value: { number: "D-0050" } });
    const [[, [args]]] = f.queries[0].calls as [string, [{ p: { message: string; source: string } }]][];
    expect(args.p).toMatchObject({ source: "phone", message: "Un miroir rond\n\nDimensions : largeur 80 cm" });
    expect(f.refreshed).toEqual(["path:/admin/requests", "path:/admin"]);
  });

  it("names each field to correct, and a blocked client on the phone field", async () => {
    expect(await execute(enterRequest, { name: "", phone: "", message: "" }, fakeCtx().ctx)).toMatchObject({ ok: false, invalid: "Corrigez les champs en rouge.", fields: { name: expect.any(String), phone: expect.any(String), message: expect.any(String) } });
    expect(await execute(enterRequest, ok, fakeCtx({ answers: [{ error: { message: "blocked" } }] }).ctx)).toMatchObject({ fields: { phone: expect.stringContaining("bloqué") } });
    expect(await execute(enterRequest, ok, fakeCtx({ answers: [{ error: { message: "boom" } }] }).ctx)).toEqual({ ok: false, failed: "La demande n'a pas été enregistrée. Réessayez." });
  });
});

describe("requests.draft_reply", () => {
  it("gives the ready-written greeting when no AI key is set", async () => {
    const f = fakeCtx({ answers: [{ data: { number: "D-0042", lang: "fr", clients: { name: "Salma", city: null } } }, { data: [] }] });
    const o = await execute(draftReply, { id: ID }, f.ctx);
    expect(o).toMatchObject({ ok: true, value: { ai: false, text: expect.stringContaining("Salma") } });
    for (const q of f.queries) for (const [m] of q.calls) expect(["insert", "update", "delete"]).not.toContain(m);
  });
});

describe("leads.mark_handled", () => {
  it("marks a lead handled, and says so when it is gone", async () => {
    const f = fakeCtx({ answers: [{ data: [{ id: ID }] }] });
    expect(await execute(markLead, { id: ID, handled: true }, f.ctx)).toEqual({ ok: true, value: { id: ID, handled: true } });
    expect(await execute(markLead, { id: ID, handled: true }, fakeCtx({ answers: [{ data: [] }] }).ctx)).toEqual({ ok: false, conflict: "Ce contact n'existe plus." });
  });
});
