import { describe, expect, it } from "vitest";
import { scrubEvent, scrubText } from "./scrub";

describe("scrubText", () => {
  it("hides e-mail addresses", () => {
    expect(scrubText("no client for sara.b+shop@gmail.com here")).toBe("no client for [email] here");
  });

  it("hides Moroccan phone numbers, written every usual way", () => {
    for (const n of ["0612345678", "06 12 34 56 78", "06.12.34.56.78", "+212612345678", "+212 6 12 34 56 78", "00212612345678", "0522-12-34-56"])
      expect(scrubText(`call ${n} now`), n).toBe("call [phone] now");
  });

  it("hides international numbers", () => {
    expect(scrubText("tel +33 6 12 34 56 78")).toBe("tel [phone]");
  });

  it("keeps ordinary numbers: prices, sizes, years, order refs, ids", () => {
    const s = "order INT-7K3QXA total 4500 DH, 120x80 cm, 2026, line 42, uuid 5f7b6dc6-c2ee-4c15-9795-2d1d3cf1e36e";
    expect(scrubText(s)).toBe(s);
  });

  it("hides the secret in a client tracking or pay link", () => {
    expect(scrubText("https://interya.ma/suivi/Abc123_xyz-987/avis")).toBe("https://interya.ma/suivi/[token]/avis");
    expect(scrubText("/payer/Zz9_-aa")).toBe("/payer/[token]");
  });

  it("drops every query string from a link (one-time login codes, edit tokens)", () => {
    expect(scrubText("GET https://interya.ma/admin/auth/confirm?token_hash=abc&type=invite failed")).toBe(
      "GET https://interya.ma/admin/auth/confirm?[query] failed",
    );
  });
});

describe("scrubEvent", () => {
  it("removes cookies, request bodies and sensitive headers, and keeps the rest of the request", () => {
    const out = scrubEvent({
      request: {
        url: "https://interya.ma/fr/commande?ref=x",
        method: "POST",
        cookies: { "sb-access-token": "secret" },
        data: { name: "Sara", phone: "0612345678" },
        query_string: "ref=x",
        headers: { cookie: "a=b", authorization: "Bearer t", "x-forwarded-for": "1.2.3.4", "user-agent": "Safari" },
      },
    });
    expect(out.request).toEqual({ url: "https://interya.ma/fr/commande?[query]", method: "POST", headers: { "user-agent": "Safari" } });
  });

  it("keeps the user's id only", () => {
    expect(scrubEvent({ user: { id: "u1", email: "a@b.co", ip_address: "1.2.3.4", username: "Sara" } }).user).toEqual({ id: "u1" });
  });

  it("scrubs messages, exception values, breadcrumbs and extra data, however deep", () => {
    const out = scrubEvent({
      message: "failed for a@b.co",
      exception: { values: [{ type: "Error", value: "phone 0612345678 refused" }] },
      breadcrumbs: [{ category: "fetch", data: { url: "/suivi/tok123/payer" } }],
      extra: { form: { nested: { email: "x@y.ma" } } },
    });
    expect(out.message).toBe("failed for [email]");
    expect(out.exception?.values?.[0].value).toBe("phone [phone] refused");
    expect(out.breadcrumbs?.[0].data?.url).toBe("/suivi/[token]/payer");
    expect(out.extra).toEqual({ form: { nested: { email: "[email]" } } });
  });

  it("keeps stack frames intact so the trace stays readable", () => {
    const frame = { filename: "app/[lang]/commande/actions.ts", function: "placeOrder", lineno: 120 };
    expect(scrubEvent({ exception: { values: [{ stacktrace: { frames: [frame] } }] } }).exception?.values?.[0].stacktrace?.frames?.[0]).toEqual(frame);
  });

  it("does not loop on a value that refers to itself", () => {
    const a: Record<string, unknown> = { note: "a@b.co" };
    a.self = a;
    expect(() => scrubEvent({ extra: a })).not.toThrow();
  });
});
