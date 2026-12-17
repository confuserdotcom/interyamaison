import { describe, expect, test } from "vitest";
import { fakeSender } from "@/lib/integrations/email";
import type { CleanRequest } from "./parse";
import { clientIp, ipHash, notifyNewRequest } from "./submit";

const v: CleanRequest = {
  source: "configurator", lang: "fr", name: "Salma Benali", phone: "+212612345678", email: "salma@example.com",
  city: "Berkane", topic: null, message: "Pour l'entrée", reply_by: "phone", design: null, design_doc: null, design_token: null, brief: null, files: [],
};
const saved = { id: "r1", number: "D-2026-0007", spam: false };
const atelier = { name: "Interya", email: "atelier@example.com" };
const setup = () => {
  const logs: unknown[] = [], events: unknown[] = [];
  return { logs, events, log: async (x: unknown) => void logs.push(x), event: async (x: unknown) => void events.push(x) };
};

describe("notifyNewRequest", () => {
  test("tells the atelier and confirms to the client, and logs both", async () => {
    const sender = fakeSender(), s = setup();
    await notifyNewRequest(saved, v, { sender, atelier, ...s });
    const [alert, auto] = sender.sent;
    expect(alert.to).toBe("atelier@example.com");
    expect(alert.subject).toBe("Nouvelle demande D-2026-0007 de Salma Benali (Configurateur)");
    expect(alert.text).toContain("Téléphone : 06 12 34 56 78");
    expect(alert.text).toContain("/admin/requests/D-2026-0007");
    expect(alert.replyTo).toBe("salma@example.com");
    expect(auto.to).toBe("salma@example.com");
    expect(auto.subject).toBe("Nous avons bien reçu votre demande D-2026-0007");
    expect(auto.replyTo).toBe("atelier@example.com");
    expect(s.logs).toHaveLength(2);
    expect(s.events).toEqual([{ request_id: "r1", kind: "auto_reply", body: auto.subject, meta: { email_id: "fake-2" } }]);
  });

  test("no e-mail given: only the atelier hears of it", async () => {
    const sender = fakeSender(), s = setup();
    await notifyNewRequest(saved, { ...v, email: null }, { sender, atelier, ...s });
    expect(sender.sent.map((m) => m.to)).toEqual(["atelier@example.com"]);
  });

  test("the automatic confirmation switched off: only the atelier hears of it", async () => {
    const sender = fakeSender(), s = setup();
    await notifyNewRequest(saved, v, { sender, atelier, autoReply: false, ...s });
    expect(sender.sent.map((m) => m.to)).toEqual(["atelier@example.com"]);
    expect(s.events).toEqual([]);
  });

  test("spam, or e-mail not set up: nothing is sent", async () => {
    const sender = fakeSender(), s = setup();
    await notifyNewRequest({ ...saved, spam: true }, v, { sender, atelier, ...s });
    await notifyNewRequest(saved, v, { sender: null, atelier, ...s });
    expect(sender.sent).toEqual([]);
  });

  test("a failed e-mail is logged, never thrown", async () => {
    const s = setup();
    const sender = { send: async () => { throw new Error("503 down"); } };
    await expect(notifyNewRequest(saved, v, { sender, atelier, ...s })).resolves.toBeUndefined();
    expect(s.logs).toMatchObject([{ kind: "alert", ok: false }, { kind: "auto_reply", ok: false }]);
    expect(s.events).toEqual([]);
  });
});

describe("the visitor's address", () => {
  test("only a keyed hash is kept", () => {
    const h = ipHash("196.12.0.1", "secret");
    expect(h).toHaveLength(22);
    expect(h).not.toContain("196");
    expect(ipHash("196.12.0.1", "other")).not.toBe(h);
  });
  test("the first forwarded address is the visitor's", () => {
    expect(clientIp("196.12.0.1, 10.0.0.1")).toBe("196.12.0.1");
    expect(clientIp(null)).toBeNull();
  });
});
