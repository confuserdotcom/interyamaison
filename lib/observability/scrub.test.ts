import { describe, expect, it } from "vitest";
import { scrubEvent, scrubSpan, scrubText } from "./scrub";

describe("scrubText", () => {
  it("hides the query after a tracking or pay link token too", () => {
    expect(scrubText("/fr/suivi/abc123?code=999")).toBe("/fr/suivi/[token]?[query]");
  });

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

describe("scrubSpan", () => {
  // Sentry 11 streams spans one by one and skips beforeSendTransaction; beforeSendSpan is the net
  const span = {
    trace_id: "t1",
    span_id: "s1",
    name: "GET /fr/suivi/abc123secret?code=999",
    start_timestamp: 1,
    status: "ok" as const,
    is_segment: true,
    attributes: {
      "url.full": "https://interya.ma/payer/tok_live_1?ref=CMD-1",
      "db.query.text": "select * from clients where email = 'ana@client.ma'",
      "http.request.header.cookie": "sb-access-token=xyz",
      "http.request.header.authorization": "Bearer xyz",
      "client.address": "41.250.1.2",
      "http.response.status_code": 200,
      "sentry.op": "http.server",
    },
  };
  const out = scrubSpan(span);

  it("hides link secrets, query strings, e-mails and phones in the name and attributes", () => {
    expect(out.name).toBe("GET /fr/suivi/[token]?[query]");
    expect(out.attributes["url.full"]).toBe("https://interya.ma/payer/[token]?[query]");
    expect(out.attributes["db.query.text"]).toContain("[email]");
  });

  it("drops cookies, authorization and the client's IP address", () => {
    expect(Object.keys(out.attributes)).not.toEqual(expect.arrayContaining(["http.request.header.cookie"]));
    expect(out.attributes).not.toHaveProperty("http.request.header.authorization");
    expect(out.attributes).not.toHaveProperty("client.address");
  });

  it("keeps ids, numbers and the operation so the trace still lines up", () => {
    expect([out.trace_id, out.span_id, out.is_segment]).toEqual(["t1", "s1", true]);
    expect(out.attributes["http.response.status_code"]).toBe(200);
    expect(out.attributes["sentry.op"]).toBe("http.server");
  });
});
