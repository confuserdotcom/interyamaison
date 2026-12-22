import { describe, expect, test } from "vitest";
import { DEFAULT_SPEC, toQuery } from "@/lib/mirror";
import { fromAddress } from "@/lib/design/document";
import { designFromQuery, parseRequest } from "./parse";

const base = { name: "Salma Benali", phone: "06 12 34 56 78", message: "Un miroir arche", consent: true, openMs: 9000 };

describe("parseRequest", () => {
  test("a good contact request comes out clean", () => {
    expect(parseRequest({ ...base, email: " Salma@Example.COM ", city: " Berkane ", replyBy: "email", lang: "en" })).toEqual({
      ok: true,
      value: {
        source: "contact", lang: "en", name: "Salma Benali", phone: "+212612345678", email: "salma@example.com",
        city: "Berkane", topic: null, message: "Un miroir arche", reply_by: "email", design: null, design_doc: null, design_token: null, brief: null, files: [],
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

describe("a request from the studio carries the whole design (CON-21)", () => {
  const wall = fromAddress(new URLSearchParams(`type=neon&text=salam&w=90&r=salon&x=100&y=160&more=${encodeURIComponent("s=round&w=70&f=oak&x=-40")}`));
  const token = "a".repeat(64);
  const read = (over: object) => { const r = parseRequest({ ...base, message: "", source: "configurator", ...over }); return r.ok && "value" in r ? r.value : null; };

  test("the design, the saved link it came from, and the first mirror as the admin reads it", () => {
    const v = read({ document: JSON.parse(JSON.stringify(wall)), token })!;
    expect(v.design_doc).toEqual(wall);
    expect(v.design_token).toBe(token);
    expect(v.design).toMatchObject({ v: 1, spec: { shape: "round", width: 70, frame: "oak", room: "salon" } });
  });
  test("a wall without a mirror has no mirror", () => {
    expect(read({ document: { ...wall, items: wall.items.slice(0, 1) } })).toMatchObject({ design: null, design_token: null });
  });
  test("a broken design or token never refuses the request", () => {
    expect(read({ document: { v: 9 }, token })).toMatchObject({ design: null, design_doc: null, design_token: null });
    expect(read({ document: wall, token: "x" })).toMatchObject({ design_token: null });
  });
  test("other forms cannot send one", () => {
    const r = parseRequest({ ...base, document: wall, token });
    expect(r.ok && "value" in r && r.value).toMatchObject({ design: null, design_doc: null, design_token: null });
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

describe("the pro form", () => {
  const F = "0b8f2c1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b";
  const pro = { ...base, source: "pro", brief: { business: "hotel", company: " Riad Nour ", pieces: "12", deadline: "quarter", budget: "unknown" } };

  test("a dental practice or clinic is a business the form knows (CON-120)", () => {
    const r = parseRequest({ ...pro, brief: { ...pro.brief, business: "clinic" } });
    expect(r.ok && "value" in r && r.value).toMatchObject({ brief: { business: "clinic" } });
  });

  test("a brief comes out clean, with its files", () => {
    const r = parseRequest({ ...pro, files: [{ path: `req/${F}/0.dxf`, name: "C:\\plans\\salle.dxf" }, { path: `req/${F}/0.dxf`, name: "again" }] });
    expect(r.ok && "value" in r && r.value).toMatchObject({
      source: "pro",
      brief: { business: "hotel", company: "Riad Nour", pieces: 12, deadline: "quarter", budget: "unknown" },
      files: [{ path: `req/${F}/0.dxf`, name: "salle.dxf" }],
    });
  });

  test("the kind of business is needed; odd values are dropped", () => {
    expect(parseRequest({ ...pro, brief: { business: "casino" } })).toEqual({ ok: false, errors: { business: true } });
    const r = parseRequest({ ...pro, brief: { business: "other", pieces: -3, deadline: "yesterday", budget: 1e9 } });
    expect(r.ok && "value" in r && r.value.brief).toEqual({ business: "other", company: null, pieces: null, deadline: null, budget: null });
  });

  test("files: bad paths, other folders and the sixth are left out", () => {
    const other = "1b8f2c1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b";
    const files = [
      { path: "req/../etc/0.dxf", name: "x" }, { path: `req/${F}/1.png`, name: "a.png" },
      { path: `req/${other}/2.png`, name: "b.png" }, { path: `req/${F}/9.png`, name: "c.png" }, "nope",
    ];
    const r = parseRequest({ ...pro, files });
    expect(r.ok && "value" in r && r.value.files).toEqual([{ path: `req/${F}/1.png`, name: "a.png" }]);
  });

  test("a contact request has no brief, a configurator one no files", () => {
    const c = parseRequest({ ...base, brief: { business: "hotel" } });
    expect(c.ok && "value" in c && c.value.brief).toBeNull();
    const d = parseRequest({ ...base, source: "configurator", files: [{ path: `req/${F}/0.png`, name: "a" }] });
    expect(d.ok && "value" in d && d.value.files).toEqual([]);
  });
});
