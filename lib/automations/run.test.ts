import { describe, expect, test } from "vitest";
import { fakeSender } from "@/lib/integrations/email";
import type { Due } from "./messages";
import { type AutomationDb, type Key, type Settings, authorized, runAutomations } from "./run";

const SETTINGS: Settings = { unanswered: { on: true, wait: 24 }, quote_followup: { on: true, wait: 3 } };
const DUE = (): Due & { automations: Settings } => ({
  now: "2026-11-23T09:30:00Z", today: "2026-11-23", automations: SETTINGS,
  unanswered: [
    { subject: "r1", number: "D-2026-0010", client: "Amal Idrissi", source: "contact", created_at: "2026-11-21T08:00:00Z" },
    { subject: "r2", number: "D-2026-0011", client: "Karim B.", source: "configurator", created_at: "2026-11-21T09:00:00Z" },
  ],
  quote_followup: [
    { subject: "q1", number: "V-2026-0004", client: "Sara Lamrani", email: "sara@example.com", lang: "en", total_c: 300000, sent_at: "2026-11-19T10:00:00Z", valid_until: null },
    { subject: "q2", number: "V-2026-0005", client: "Omar", email: null, lang: "fr", total_c: 100000, sent_at: "2026-11-19T10:00:00Z", valid_until: null },
  ],
  late_orders: [{ number: "C-2026-0002", client: "Nadia", due_on: "2026-11-20", status: "in_production" }],
  late_subject: "2026-11-23",
  balance_due: [{ subject: "o9", number: "C-2026-0009", client: "Youssef", owed_c: 250000, held_c: 50000, delivered_at: "2026-11-18T15:00:00Z" }],
  review_request: [
    { subject: "o5", number: "C-2026-0005", client: "Hind Tazi", email: "hind@example.com", lang: "fr", quote: "q1", delivered_at: "2026-11-17T11:00:00Z" },
    { subject: "o6", number: "C-2026-0006", client: "Ali", email: null, lang: "fr", quote: "q2", delivered_at: "2026-11-17T11:00:00Z" },
  ],
  weekly_summary: { subject: "2026-W48", from: "2026-11-16", to: "2026-11-22", requests: 12, quotes: 5, quoted_c: 1250000, orders: 2, ordered_c: 640000, received_c: 320000, unanswered: 2, late: 1, shapes: [{ key: "arch", n: 4 }, { key: "round", n: 2 }] },
});

/** a ledger in memory, like the database's: a subject is taken once */
function memoryDb(due = DUE()) {
  const ledger = new Map<string, boolean | null>(), notes: unknown[] = [], logs: { kind: string; ok: boolean }[] = [];
  const db: AutomationDb & { ledger: typeof ledger; notes: unknown[]; logs: typeof logs } = {
    ledger, notes, logs,
    async due() { return due; },
    async claim(key: Key, subjects: string[]) {
      return subjects.filter((s) => { const k = `${key}:${s}`; if (ledger.has(k)) return false; ledger.set(k, null); return true; });
    },
    async done(key, subjects, ok) {
      for (const s of subjects) { const k = `${key}:${s}`; if (ledger.get(k) !== null) continue; if (ok) ledger.set(k, true); else ledger.delete(k); }
    },
    async token(q) { return q === "q1" ? "a".repeat(64) : null; },
    async note(q) { notes.push(q); },
    async log(r) { logs.push(r); },
    async whatsapp() { return false; },
  };
  return db;
}
const deps = (db: AutomationDb, sender = fakeSender()) => ({
  db, sender, now: new Date("2026-11-23T09:30:00Z"), atelier: { name: "Interya", email: "atelier@example.com" },
  admin: "https://interya.ma", track: (t: string) => `https://interya.ma/suivi/${t}`, reviewAsk: true,
});

describe("runAutomations", () => {
  test("a client inside the free WhatsApp window gets WhatsApp, not e-mail; others keep e-mail; no phone, no e-mail: given back", async () => {
    const due = DUE();
    due.quote_followup = [{ ...due.quote_followup[0], phone: "+212600000001" }, { ...due.quote_followup[1], subject: "q3", number: "V-2026-0006", phone: "+212600000002" }];
    const db = memoryDb(due), sender = fakeSender();
    const wa: { phone: string; text: string; template: unknown }[] = [];
    db.token = async () => "a".repeat(64);
    db.whatsapp = async (p) => { if (p.phone === "+212600000002") { wa.push(p); return true; } return false; };
    const r = await runAutomations(deps(db, sender));
    expect(wa).toHaveLength(1);
    expect(wa[0].text).toContain("https://interya.ma/suivi/");
    expect(wa[0].template).toEqual({ name: "quote_followup", params: ["Omar", "V-2026-0006"] });
    expect(r.quote_followup).toEqual({ due: 2, sent: 2, failed: 0 });
    expect(sender.sent.filter((m) => m.to === "sara@example.com")).toHaveLength(1);
  });

  test("the review ask stays off until the owner switches it on: nothing sent, nothing claimed (ADR 0035)", async () => {
    const db = memoryDb(), sender = fakeSender();
    const wa: unknown[] = [];
    db.token = async () => "a".repeat(64);
    db.whatsapp = async (p) => { wa.push(p); return true; };
    const r = await runAutomations({ ...deps(db, sender), reviewAsk: undefined });
    expect(r.review_request).toBeUndefined();
    expect(sender.sent.some((m) => m.to === "hind@example.com")).toBe(false);
    expect([...db.ledger.keys()].some((k) => k.startsWith("review_request:"))).toBe(false);
    // the other client messages are not touched by this switch
    expect(r.quote_followup?.sent).toBeGreaterThan(0);
  });

  test("a phone-only client outside the window is given back, not counted as a failure", async () => {
    const due = DUE();
    due.review_request = [{ ...due.review_request[1], quote: "q1", phone: "+212600000003" }];
    const db = memoryDb(due);
    const r = await runAutomations(deps(db));
    expect(r.review_request).toEqual({ due: 1, sent: 0, failed: 0 });
    expect(db.ledger.has("review_request:o6")).toBe(false);
  });

  test("one digest per alert to the atelier, one e-mail per quote to clients with an address", async () => {
    const db = memoryDb(), sender = fakeSender();
    const r = await runAutomations(deps(db, sender));
    expect(r).toEqual({
      unanswered: { due: 2, sent: 2, failed: 0 }, late_orders: { due: 1, sent: 1, failed: 0 }, balance_due: { due: 1, sent: 1, failed: 0 },
      weekly_summary: { due: 1, sent: 1, failed: 0 }, quote_followup: { due: 1, sent: 1, failed: 0 },
      review_request: { due: 1, sent: 1, failed: 0 },
      balance_reminder: { due: 0, sent: 0, failed: 0 }, delivery_reminder: { due: 0, sent: 0, failed: 0 }, visit_reminder: { due: 0, sent: 0, failed: 0 },
    });
    const [un, late, bal, week, fu, rv] = sender.sent;
    expect(un).toMatchObject({ to: "atelier@example.com", subject: "2 demandes sans réponse depuis 24 h" });
    expect(un.text).toContain("https://interya.ma/admin/requests/D-2026-0010");
    expect(un.text).toContain("Amal Idrissi (Contact)");
    expect(late.subject).toBe("Commande C-2026-0002 en retard");
    expect(late.text).toContain("prévue le 20 novembre, en fabrication");
    expect(bal.subject).toBe("Solde à encaisser : C-2026-0009");
    expect(bal.text.replace(/[\u202f\u00a0]/g, " ")).toContain("reste 2 500 MAD (et 500 MAD chez le livreur)");
    expect(week.subject).toBe("La semaine du 16 novembre au 22 novembre");
    expect(week.text).toContain("- 12 demandes reçues");
    expect(week.text).toContain("Les formes les plus demandées : arche (4), ronde (2).");
    expect(week.text).toContain("À voir aujourd'hui : 2 demandes sans réponse, 1 commande en retard.");
    expect(week.text).toContain("/admin/dashboard?p=custom&from=2026-11-16&to=2026-11-22");
    expect(fu).toMatchObject({ to: "sara@example.com", subject: "Your quote V-2026-0004", replyTo: "atelier@example.com" });
    expect(fu.text).toContain(`https://interya.ma/suivi/${"a".repeat(64)}`);
    expect(fu.text).toContain("Hello Sara,");
    expect(rv).toMatchObject({ to: "hind@example.com", subject: "Votre miroir vous plaît ? (C-2026-0005)", replyTo: "atelier@example.com" });
    expect(rv.text).toContain(`https://interya.ma/suivi/${"a".repeat(64)}#avis`);
    expect(rv.text).toContain("Bonjour Hind,");
    expect(db.notes).toEqual([{ quote: "q1" }, { order: "o5" }]);
    expect(db.ledger.has("review_request:o6")).toBe(false);
    // the quote with no e-mail is left for the home page's list
    expect(db.ledger.has("quote_followup:q2")).toBe(false);
    expect([...db.ledger.values()].every((v) => v === true)).toBe(true);
  });

  test("client reminders: e-mail with the client's own page, WhatsApp inside the window, phone-only given back, a visit with no request is e-mail only", async () => {
    const due = DUE() as Due & { automations: Settings } & Record<string, unknown>;
    const to = { lang: "fr", token: "t".repeat(64) };
    due.balance_reminder = [
      { ...to, subject: "o1:1", nth: 1, order: "o1", number: "C-2026-0001", client: "Leila Amrani", email: "leila@example.com", phone: null, owed_c: 120000, delivered_at: "2026-11-19T10:00:00Z" },
      { ...to, subject: "o2:2", nth: 2, order: "o2", number: "C-2026-0002", client: "Hamid", email: null, phone: "+212600000009", owed_c: 50000, delivered_at: "2026-11-10T10:00:00Z" },
    ];
    due.delivery_reminder = [
      { ...to, subject: "d1:2026-11-24", order: "o3", number: "C-2026-0003", client: "Rim", email: null, phone: "+212600000010", on: "2026-11-24", slot: "morning", city: "Oujda", install: true, owed_c: 0 },
    ];
    due.visit_reminder = [
      { ...to, token: null, subject: "a1:2026-11-24T10:00", request: null, number: null, client: "Yassine", email: "yassine@example.com", phone: "+212600000011", kind: "showroom", starts_at: "2026-11-24T10:00:00Z", address: null, city: null },
    ];
    const db = memoryDb(due), sender = fakeSender();
    const wa: { phone: string; text: string }[] = [];
    db.whatsapp = async (p) => { if (p.phone === "+212600000010") { wa.push(p); return true; } return false; };
    const r = await runAutomations({ ...deps(db, sender), atelier: { name: "Interya", email: "atelier@example.com", place: "Bd Mbarek Bekkay, Oujda" } });
    expect(r.balance_reminder).toEqual({ due: 2, sent: 1, failed: 0 });
    expect(r.delivery_reminder).toEqual({ due: 1, sent: 1, failed: 0 });
    expect(r.visit_reminder).toEqual({ due: 1, sent: 1, failed: 0 });
    const bal = sender.sent.find((m) => m.to === "leila@example.com")!;
    expect(bal.subject).toBe("Solde à régler : C-2026-0001");
    expect(bal.text).toContain(`https://interya.ma/suivi/${"t".repeat(64)}`);
    expect(bal.text).toContain("Bonjour Leila,");
    // the phone-only second reminder stays for the home page's card
    expect(db.ledger.has("balance_reminder:o2:2")).toBe(false);
    expect(wa[0].text).toContain("Nous livrons votre commande C-2026-0003 demain, mardi 24 novembre, dans la matinée, à Oujda. Nous la posons sur place.");
    const visit = sender.sent.find((m) => m.to === "yassine@example.com")!;
    expect(visit.subject).toBe("Votre visite au showroom demain à 10h00");
    expect(visit.text).toContain("au showroom (Bd Mbarek Bekkay, Oujda)");
    expect(visit.text).not.toContain("/suivi/");
    expect(db.notes).toContainEqual({ order: "o1" });
    // a WhatsApp send is in the conversation already; a visit with no request has nowhere to note
    expect(db.notes).toEqual([{ quote: "q1" }, { order: "o5" }, { order: "o1" }]);
  });

  test("a second run at once sends nothing again", async () => {
    const db = memoryDb(), sender = fakeSender();
    await Promise.all([runAutomations(deps(db, sender)), runAutomations(deps(db, sender))]);
    expect(sender.sent).toHaveLength(6);
    await runAutomations(deps(db, sender));
    expect(sender.sent).toHaveLength(6);
  });

  test("a failed e-mail is given back for the next hour and logged", async () => {
    const db = memoryDb();
    const broken = { async send() { throw new Error("503 Resend down"); } };
    const r = await runAutomations({ ...deps(db), sender: broken });
    expect(r.unanswered).toEqual({ due: 2, sent: 0, failed: 2 });
    expect(r.quote_followup).toEqual({ due: 1, sent: 0, failed: 1 });
    expect(r.review_request).toEqual({ due: 1, sent: 0, failed: 1 });
    expect(db.ledger.size).toBe(0);
    expect(db.logs.every((l) => !l.ok)).toBe(true);
    const sender = fakeSender();
    await runAutomations(deps(db, sender));
    expect(sender.sent).toHaveLength(6);
  });

  test("without e-mail nothing is claimed; a broken database is reported, never thrown", async () => {
    const db = memoryDb();
    expect(await runAutomations({ ...deps(db), sender: null })).toEqual({ off: true });
    expect(db.ledger.size).toBe(0);
    const bad = { ...memoryDb(), async due(): Promise<never> { throw new Error("timeout"); } };
    expect(await runAutomations(deps(bad))).toEqual({ error: "Error: timeout" });
  });

  test("a quote whose link is missing is not sent and stays due", async () => {
    const due = DUE();
    due.quote_followup = [{ ...due.quote_followup[0], subject: "q3" }];
    const db = memoryDb(due), sender = fakeSender();
    const r = await runAutomations(deps(db, sender));
    expect(r.quote_followup).toEqual({ due: 1, sent: 0, failed: 1 });
    expect(db.ledger.has("quote_followup:q3")).toBe(false);
  });
});

describe("authorized", () => {
  const secret = "s".repeat(32);
  test("only the exact bearer secret, and never when none is set or it is short", () => {
    expect(authorized(`Bearer ${secret}`, secret)).toBe(true);
    expect(authorized(`Bearer ${secret}x`, secret)).toBe(false);
    expect(authorized(secret, secret)).toBe(false);
    expect(authorized(null, secret)).toBe(false);
    expect(authorized("Bearer ", "")).toBe(false);
    expect(authorized("Bearer short", "short")).toBe(false);
  });
});

describe("phones", () => {
  const quiet = () => ({ ...DUE(), unanswered: [], quote_followup: [], late_orders: [], balance_due: [], review_request: [], weekly_summary: null });
  test("the digests also go to phones; with no e-mail the phones alone still get them", async () => {
    const calls: [string, string, string | undefined][] = [];
    const notify = async (a: string, p: { title: string }, u?: string) => { calls.push([a, p.title, u]); return { sent: 1 }; };
    const db = memoryDb({ ...quiet(), unanswered: DUE().unanswered });
    const r = await runAutomations({ ...deps(db), sender: null, notify });
    expect(r.unanswered).toEqual({ due: 2, sent: 2, failed: 0 });
    expect(calls).toEqual([["unanswered", "Demandes sans réponse", undefined]]);
    expect(await runAutomations({ ...deps(memoryDb()), sender: null, notify: null })).toEqual({ off: true });
  });

  test("an e-mail digest still counts when no phone is subscribed", async () => {
    const db = memoryDb({ ...quiet(), unanswered: DUE().unanswered }), sender = fakeSender();
    const r = await runAutomations({ ...deps(db, sender), notify: async () => ({ sent: 0 }) });
    expect(r.unanswered).toEqual({ due: 2, sent: 2, failed: 0 });
    expect(sender.sent).toHaveLength(1);
  });

  test("the morning brief: one per person per day, nothing when nothing waits", async () => {
    const calls: [string, string, string | undefined][] = [];
    const notify = async (a: string, p: { body: string }, u?: string) => { calls.push([a, p.body, u]); return { sent: 1 }; };
    const b = { role: "staff" as const, visits: 1, deliveries: 0, unanswered: 0, late: 0, owed_c: null, reviews: null };
    const db = memoryDb({ ...quiet(), morning_brief: [{ ...b, subject: "u1:d", user: "u1" }, { ...b, visits: 0, subject: "u2:d", user: "u2" }] });
    const r = await runAutomations({ ...deps(db), notify });
    expect(calls).toEqual([["morning_brief", "1 visite", "u1"]]);
    expect(r.morning_brief).toEqual({ due: 2, sent: 1, failed: 0 });
    expect(db.ledger.get("morning_brief:u2:d")).toBe(true);
    calls.length = 0;
    await runAutomations({ ...deps(db), notify });
    expect(calls).toEqual([]);
  });
});
