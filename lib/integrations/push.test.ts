import { createECDH, randomBytes } from "node:crypto";
import webpush from "web-push";
import { describe, expect, test, vi } from "vitest";
import { fakePush, localPushApi, pushSender, vapidSender, vapidSubject } from "./push";

const keys = { ...webpush.generateVAPIDKeys(), subject: "mailto:atelier@example.com" };
const b64u = (b: Buffer) => b.toString("base64url");
const device = (endpoint: string) => {
  const e = createECDH("prime256v1"); e.generateKeys();
  return { endpoint, p256dh: b64u(e.getPublicKey()), auth: b64u(randomBytes(16)) };
};
const payload = { title: "Nouvelle demande D-2026-0001", body: "Salma, Oujda", url: "/admin/requests/D-2026-0001" };
const answer = (status: number) => vi.fn(async () => new Response(null, { status }));

describe("push sender", () => {
  test("posts an encrypted, signed message to the device's push service", async () => {
    const f = answer(201);
    const s = vapidSender(keys, f as never);
    expect(await s.send(device("https://fcm.googleapis.com/fcm/send/abc"), payload)).toBe("ok");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe("https://fcm.googleapis.com/fcm/send/abc");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toMatch(/^vapid t=.+, k=/);
    expect(init.headers["Content-Encoding"]).toBe("aes128gcm");
    expect(JSON.stringify(init.body)).not.toContain("Salma");
    expect(s.publicKey).toBe(keys.publicKey);
  });
  test("a device that is gone, a failure, a network error", async () => {
    expect(await vapidSender(keys, answer(410) as never).send(device("https://p.example/x"), payload)).toBe("gone");
    expect(await vapidSender(keys, answer(404) as never).send(device("https://p.example/x"), payload)).toBe("gone");
    expect(await vapidSender(keys, answer(500) as never).send(device("https://p.example/x"), payload)).toBe("failed");
    const boom = vi.fn(async () => { throw new Error("offline"); });
    expect(await vapidSender(keys, boom as never).send(device("https://p.example/x"), payload)).toBe("failed");
  });
  test("plain http only to the local stand-in", async () => {
    const f = answer(201);
    expect(await vapidSender(keys, f as never).send(device("http://evil.example/x"), payload)).toBe("failed");
    expect(f).not.toHaveBeenCalled();
    expect(await vapidSender(keys, f as never, "http://127.0.0.1:3196").send(device("http://127.0.0.1:3196/push/a"), payload)).toBe("ok");
    expect(localPushApi("http://127.0.0.1:3196")).toBe("http://127.0.0.1:3196");
    expect(localPushApi("http://example.com:80")).toBeUndefined();
  });
  test("the fake keeps what it sent and answers what it is told", async () => {
    const p = fakePush({ "https://p.example/dead": "gone" });
    expect(await p.send(device("https://p.example/live"), payload)).toBe("ok");
    expect(await p.send(device("https://p.example/dead"), payload)).toBe("gone");
    expect(p.sent.map((x) => x.endpoint)).toEqual(["https://p.example/live", "https://p.example/dead"]);
  });
  test("no keys, no sender", () => {
    vi.stubEnv("VAPID_PUBLIC_KEY", ""); vi.stubEnv("VAPID_PRIVATE_KEY", "");
    expect(pushSender()).toBeNull();
    vi.unstubAllEnvs();
  });
  test("the contact sent to push services is https or mailto", () => {
    expect(vapidSubject(undefined, "https://interya.ma")).toBe("https://interya.ma");
    expect(vapidSubject(undefined, "http://localhost:3187")).toBe("mailto:admin@localhost");
    expect(vapidSubject("mailto:atelier@interya.ma", "http://localhost:3187")).toBe("mailto:atelier@interya.ma");
    expect(vapidSubject("http://x", "https://interya.ma")).toBe("https://interya.ma");
  });
});
