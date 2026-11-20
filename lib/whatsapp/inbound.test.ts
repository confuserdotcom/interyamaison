import { describe, expect, test } from "vitest";
import { type InboundDeps, handleInbound } from "./inbound";

const msg = { id: "wamid.1", from: "212612345678", name: "Sara", text: "Bonjour ! Ma demande D-2026-0012", at: "2026-12-01T10:00:00Z" };
function deps(over: Partial<InboundDeps> = {}, store: Record<string, unknown> = {}) {
  const sent: { phone: string; text: string }[] = [];
  const claimed = new Set<string>();
  const d: InboundDeps & { sent: typeof sent } = {
    sent, atelier: "Interya",
    async store() { return { duplicate: false, request_id: "r1", number: "D-2026-0012", created: false, named: true, lang: "fr", client: "Sara Lamrani", ...store } as never; },
    async claimConfirm(id) { if (claimed.has(id)) return false; claimed.add(id); return true; },
    async autoReplyOn() { return true; },
    async link() { return "https://interya.ma/suivi/abc"; },
    async send(phone, text) { sent.push({ phone, text }); return true; },
    ...over,
  };
  return d;
}

describe("handleInbound", () => {
  test("the client's own request: one confirmation with the private link", async () => {
    const d = deps();
    expect(await handleInbound(msg, d)).toBe("confirmed");
    expect(d.sent).toHaveLength(1);
    expect(d.sent[0].phone).toBe("+212612345678");
    expect(d.sent[0].text).toContain("https://interya.ma/suivi/abc");
    // the next message on the same request: stored, no second confirmation
    expect(await handleInbound({ ...msg, id: "wamid.2" }, d)).toBe("stored");
    expect(d.sent).toHaveLength(1);
  });
  test("Meta's retry of the same message does nothing", async () => {
    expect(await handleInbound(msg, deps({}, { duplicate: true }))).toBe("duplicate");
  });
  test("a request that is not theirs, or a new contact: the generic reply, never the link", async () => {
    const d = deps({}, { named: false, created: true });
    expect(await handleInbound(msg, d)).toBe("generic");
    expect(d.sent[0].text).not.toContain("http");
  });
  test("the confirmation switch off: stored only", async () => {
    const d = deps({ async autoReplyOn() { return false; } });
    expect(await handleInbound(msg, d)).toBe("stored");
    expect(d.sent).toHaveLength(0);
  });
});
