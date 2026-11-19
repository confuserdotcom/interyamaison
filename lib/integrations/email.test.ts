import { describe, expect, test, vi } from "vitest";
import { IntegrationError } from "./types";
import { fakeSender, localApi, resendSender } from "./email";

const msg = { to: "a@b.test", subject: "Sujet", html: "<p>x</p>", text: "x", replyTo: "atelier@b.test" };

test("resend: posts the message with the key and returns the id", async () => {
  const f = vi.fn(async () => new Response(JSON.stringify({ id: "em_1" }), { status: 200 }));
  const r = await resendSender("re_key", "Interya <atelier@b.test>", f as unknown as typeof fetch).send(msg);
  expect(r).toEqual({ id: "em_1" });
  const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("https://api.resend.com/emails");
  expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_key");
  expect(JSON.parse(init.body as string)).toEqual({ from: "Interya <atelier@b.test>", to: ["a@b.test"], subject: "Sujet", html: "<p>x</p>", text: "x", reply_to: "atelier@b.test" });
});

test("resend: a refusal becomes an IntegrationError naming the service", async () => {
  const f = vi.fn(async () => new Response("domain not verified", { status: 403 }));
  await expect(resendSender("k", "f@b.test", f as unknown as typeof fetch).send(msg)).rejects.toMatchObject({ service: "email", message: expect.stringContaining("403") });
  expect(IntegrationError).toBeDefined();
});

test("fake: keeps what it sent", async () => {
  const s = fakeSender();
  await s.send(msg);
  expect(s.sent).toEqual([msg]);
});

test("resend: sends attachments as base64", async () => {
  const f = vi.fn(async () => new Response(JSON.stringify({ id: "em_2" }), { status: 200 }));
  await resendSender("k", "f@b.test", f as unknown as typeof fetch).send({ ...msg, attachments: [{ filename: "Devis-DV-2026-0001.pdf", content: Buffer.from("%PDF-1") }] });
  const [, init] = f.mock.calls[0] as unknown as [string, RequestInit];
  expect(JSON.parse(init.body as string).attachments).toEqual([{ filename: "Devis-DV-2026-0001.pdf", content: Buffer.from("%PDF-1").toString("base64") }]);
});

describe("localApi", () => {
  test("only a local address replaces Resend's", () => {
    expect(localApi("http://localhost:3198")).toBe("http://localhost:3198");
    expect(localApi("http://127.0.0.1:3198")).toBe("http://127.0.0.1:3198");
    expect(localApi("https://evil.example.com")).toBe("https://api.resend.com");
    expect(localApi("http://localhost.evil.com:80")).toBe("https://api.resend.com");
    expect(localApi(undefined)).toBe("https://api.resend.com");
  });
});
