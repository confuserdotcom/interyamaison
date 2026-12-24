import { expect, test, vi } from "vitest";
import { fakeSender } from "@/lib/integrations/email";
import { translator } from "./i18n";
import { inviteMail, mailInvite } from "./inviteMail";

const link = "https://www.interya.ma/admin/auth/confirm?token_hash=secret&type=invite&next=%2Fadmin%2Fpassword";
const p = { to: "nadia@b.test", name: "Nadia Alaoui", link };

test("carries the link, in fr and en", () => {
  const fr = inviteMail(p.name, link, translator("fr")), en = inviteMail(p.name, link, translator("en"));
  expect(fr.text).toMatch(/^Bonjour Nadia,/);
  expect(en.text).toMatch(/^Hello Nadia,/);
  expect(en.subject).not.toBe(fr.subject);
  for (const m of [fr, en]) expect(m.text).toContain(link);
});

test("sends to the person, and logs neither the link nor its token", async () => {
  const sender = fakeSender(), log = vi.fn(async () => {});
  expect(await mailInvite(p, { sender, t: translator("fr"), log })).toBe(true);
  expect(sender.sent).toHaveLength(1);
  expect(sender.sent[0].to).toBe(p.to);
  expect(sender.sent[0].html).toContain("token_hash=secret&amp;type=invite");
  expect(log).toHaveBeenCalledWith({ kind: "invite", ok: true, external_id: "fake-1" });
});

test("a refusal is reported and logged without the service's words", async () => {
  const log = vi.fn(async () => {});
  const sender = { send: async () => { throw new Error(`422 bad body ${link}`); } };
  expect(await mailInvite(p, { sender, t: translator("fr"), log })).toBe(false);
  expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
});

test("a log that fails does not turn a sent e-mail into a failure", async () => {
  expect(await mailInvite(p, { sender: fakeSender(), t: translator("fr"), log: async () => { throw new Error("db"); } })).toBe(true);
});

test("without an e-mail service nothing is sent", async () => {
  expect(await mailInvite(p, { sender: null, t: translator("fr"), log: async () => {} })).toBeNull();
});
