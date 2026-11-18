import { describe, expect, test } from "vitest";
import { DEFAULT_SPEC, toQuery } from "@/lib/mirror";
import { designFromQuery, parseRequest } from "./parse";

const base = { name: "Salma Benali", phone: "06 12 34 56 78", message: "Un miroir arche", consent: true, openMs: 9000 };

describe("parseRequest", () => {
  test("a good contact request comes out clean", () => {
    expect(parseRequest({ ...base, email: " Salma@Example.COM ", city: " Berkane ", replyBy: "email", lang: "en" })).toEqual({
      ok: true,
      value: {
        source: "contact", lang: "en", name: "Salma Benali", phone: "+212612345678", email: "salma@example.com",
        city: "Berkane", topic: null, message: "Un miroir arche", reply_by: "email", design: null,
      },
    });
  });

  test("a robot (honeypot filled, or sent at once) is spotted and nothing is stored", () => {
    expect(parseRequest({ ...base, website: "http://spam" })).toEqual({ ok: true, robot: true });
    expect(parseRequest({ ...base, openMs: 300 })).toEqual({ ok: true, robot: true });
    expect(parseRequest({ ...base, openMs: undefined })).toEqual({ ok: true, robot: true });
  });

  test("name, a way to reply, a message and consent are needed", () => {
    expect(parseRequest({ openMs: 9000 })).toEqual({ ok: false, errors: { name: true, contact: true, message: true, consent: true } });
  });

  test("an e-mail alone is enough to reply", () => {
    const r = parseRequest({ ...base, phone: "", email: "a@b.ma" });
    expect(r.ok && "value" in r && r.value.phone).toBe(null);
  });

  test("a phone or e-mail that can't be right is pointed out", () => {
    expect(parseRequest({ ...base, phone: "12", email: "not-an-email" })).toEqual({ ok: false, errors: { phone: true, email: true } });
  });

  test("the chosen way to reply must be given", () => {
    expect(parseRequest({ ...base, replyBy: "email" })).toEqual({ ok: false, errors: { email: true } });
    expect(parseRequest({ ...base, phone: "", email: "a@b.ma", replyBy: "phone" })).toEqual({ ok: false, errors: { phone: true } });
  });

  test("consent must be a real yes, not a string", () => {
    expect(parseRequest({ ...base, consent: "on" })).toEqual({ ok: false, errors: { consent: true } });
  });

  test("long text is cut, never refused", () => {
    const r = parseRequest({ ...base, name: "x".repeat(500), message: "y".repeat(9000) });
    expect(r.ok && "value" in r && [r.value.name.length, r.value.message!.length]).toEqual([120, 4000]);
  });

  test("a configurator request needs no message and keeps the design", () => {
    const query = toQuery({ ...DEFAULT_SPEC, shape: "round", width: 70, height: 70 });
    const r = parseRequest({ ...base, message: "", source: "configurator", design: query });
    expect(r.ok && "value" in r && r.value.design).toEqual(designFromQuery(query));
  });
});

describe("designFromQuery", () => {
  test("freezes the design with its format version, cleaned like the configurator does", () => {
    const d = designFromQuery("s=arch&w=99999&f=brass&evil=<script>");
    expect(d.v).toBe(1);
    expect(d.spec.shape).toBe("arch");
    expect(d.spec.width).toBeLessThan(99999);
    expect(d.query).not.toContain("evil");
  });
});
