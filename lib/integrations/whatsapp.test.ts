import { createHmac } from "node:crypto";
import { describe, expect, test } from "vitest";
import { cloudSender, fakeWhatsApp, localWaApi, parseWebhook, verifySignature, waDigits } from "./whatsapp";

describe("cloudSender", () => {
  test("sends free text and templates to the phone's messages endpoint, with the token", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ messages: [{ id: "wamid.1" }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const s = cloudSender("TOKEN", "123", f, "https://graph.test");
    expect(await s.text({ to: "212612345678", text: "Bonjour" })).toEqual({ id: "wamid.1" });
    await s.template({ to: "212612345678", name: "order_update", lang: "fr", params: ["Sara", "C-2026-0001"] });
    expect(calls[0].url).toBe("https://graph.test/v21.0/123/messages");
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer TOKEN");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ messaging_product: "whatsapp", to: "212612345678", type: "text", text: { body: "Bonjour", preview_url: true } });
    expect(JSON.parse(String(calls[1].init.body))).toEqual({
      messaging_product: "whatsapp", to: "212612345678", type: "template",
      template: { name: "order_update", language: { code: "fr" }, components: [{ type: "body", parameters: [{ type: "text", text: "Sara" }, { type: "text", text: "C-2026-0001" }] }] },
    });
  });

  test("an error from Meta throws with its status", async () => {
    const f = (async () => new Response('{"error":{"message":"bad"}}', { status: 400 })) as unknown as typeof fetch;
    await expect(cloudSender("T", "1", f).text({ to: "2126", text: "x" })).rejects.toThrow("400");
  });

  test("the fake keeps what it sent", async () => {
    const w = fakeWhatsApp();
    expect(await w.text({ to: "1", text: "a" })).toEqual({ id: "wamid.fake-1" });
    expect(w.sent).toHaveLength(1);
  });

  test("only localhost may replace Meta's address", () => {
    expect(localWaApi("http://localhost:3197")).toBe("http://localhost:3197");
    expect(localWaApi("https://evil.example")).toBe("https://graph.facebook.com");
    expect(localWaApi(undefined)).toBe("https://graph.facebook.com");
  });
});

describe("verifySignature", () => {
  const secret = "app-secret-1234567890";
  const raw = '{"object":"whatsapp_business_account"}';
  const good = `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
  test("accepts Meta's HMAC of the raw body, refuses anything else", () => {
    expect(verifySignature(raw, good, secret)).toBe(true);
    expect(verifySignature(raw + " ", good, secret)).toBe(false);
    expect(verifySignature(raw, "sha256=00", secret)).toBe(false);
    expect(verifySignature(raw, null, secret)).toBe(false);
    expect(verifySignature(raw, good, undefined)).toBe(false);
  });
});

describe("parseWebhook", () => {
  test("reads text messages and delivery statuses, skips the rest", () => {
    const body = { object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: {
      contacts: [{ wa_id: "212612345678", profile: { name: "Sara L." } }],
      messages: [
        { id: "wamid.A", from: "212612345678", timestamp: "1763550000", type: "text", text: { body: "Bonjour ! Ma demande D-2026-0012" } },
        { id: "wamid.B", from: "212612345678", timestamp: "1763550060", type: "image", image: { id: "x" } },
      ],
      statuses: [{ id: "wamid.OUT", status: "failed", recipient_id: "212612345678", errors: [{ title: "Re-engagement message" }] }],
    } }] }] };
    expect(parseWebhook(body)).toEqual({
      messages: [
        { id: "wamid.A", from: "212612345678", name: "Sara L.", text: "Bonjour ! Ma demande D-2026-0012", at: new Date(1763550000 * 1000).toISOString() },
        { id: "wamid.B", from: "212612345678", name: "Sara L.", text: "[image]", at: new Date(1763550060 * 1000).toISOString() },
      ],
      statuses: [{ id: "wamid.OUT", status: "failed", to: "212612345678", error: "Re-engagement message" }],
    });
    expect(parseWebhook({ nope: 1 })).toEqual({ messages: [], statuses: [] });
  });

  test("waDigits drops the plus", () => expect(waDigits("+212612345678")).toBe("212612345678"));
});
