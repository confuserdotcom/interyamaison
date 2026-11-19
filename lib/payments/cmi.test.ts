import { createHash } from "node:crypto";
import { describe, expect, test } from "vitest";
import { cmiAmount, cmiConfig, cmiForm, cmiHash, parseCmiAmount, readCmiCallback } from "./cmi";

const cfg = { clientId: "600000001", storeKey: "TEST|key\\1", gateway: "https://testpayment.cmi.co.ma/fim/est3Dgate" };
const sha = (s: string) => createHash("sha512").update(s, "utf8").digest("base64");

describe("cmiHash", () => {
  test("sorts names (case ignored, numbers in order), skips hash and encoding, escapes, ends with the key", () => {
    const f = { b: " 2 ", A: "x|y", field10: "ten", field2: "two", HASH: "zzz", encoding: "UTF-8", c: "back\\slash" };
    expect(cmiHash(f, "k|1")).toBe(sha("x\\|y|2|back\\\\slash|two|ten|k\\|1"));
  });

  test("the order fields arrive in changes nothing", () => {
    expect(cmiHash({ a: "1", b: "2" }, "k")).toBe(cmiHash({ b: "2", a: "1" }, "k"));
  });
});

describe("amounts", () => {
  test("centimes to CMI's 1275.00 and back, without floats", () => {
    expect(cmiAmount(127500)).toBe("1275.00");
    expect(cmiAmount(29)).toBe("0.29");
    expect(parseCmiAmount("1275.00")).toBe(127500);
    expect(parseCmiAmount("0.29")).toBe(29);
    expect(parseCmiAmount("12.5")).toBe(1250);
    expect(parseCmiAmount("1e3")).toBeNull();
    expect(parseCmiAmount("-5")).toBeNull();
    expect(parseCmiAmount(undefined)).toBeNull();
  });
});

describe("cmiConfig", () => {
  test("off without all three keys, or with a gateway that isn't CMI's", () => {
    expect(cmiConfig({})).toBeNull();
    expect(cmiConfig({ CMI_CLIENT_ID: "1", CMI_STORE_KEY: "k" })).toBeNull();
    expect(cmiConfig({ CMI_CLIENT_ID: "1", CMI_STORE_KEY: "k", CMI_GATEWAY_URL: "https://evil.example/cmi.co.ma/" })).toBeNull();
    expect(cmiConfig({ CMI_CLIENT_ID: "1", CMI_STORE_KEY: "k", CMI_GATEWAY_URL: "https://payment.cmi.co.ma/fim/est3Dgate" }))
      .toEqual({ clientId: "1", storeKey: "k", gateway: "https://payment.cmi.co.ma/fim/est3Dgate" });
  });
});

const form = () => cmiForm(cfg, {
  oid: "C-2026-0003-1", amountC: 127500, lang: "fr",
  client: { name: "Salma Benali", email: "s@example.com", phone: "+212600000000" },
  urls: { ok: "https://x.test/ok", fail: "https://x.test/fail", callback: "https://x.test/cb", shop: "https://x.test/" },
}, "abc");

describe("cmiForm", () => {
  test("posts to the gateway with the amount, the order id and a valid signature", () => {
    const { action, fields } = form();
    expect(action).toBe(cfg.gateway);
    expect(fields).toMatchObject({ clientid: "600000001", amount: "1275.00", currency: "504", oid: "C-2026-0003-1", TranType: "PreAuth", hashAlgorithm: "ver3", rnd: "abc" });
    const { HASH, ...rest } = fields;
    expect(HASH).toBe(cmiHash(rest, cfg.storeKey));
  });
});

/** what CMI posts back, signed with the store key */
const callback = (over: Record<string, string> = {}) => {
  const b = { ...form().fields, ProcReturnCode: "00", Response: "Approved", TransId: "26111812345", AuthCode: "P12345", ...over };
  delete (b as Record<string, string>).HASH;
  return { ...b, HASH: cmiHash(b, cfg.storeKey) };
};

describe("readCmiCallback", () => {
  test("an approved, signed call gives the order id, the amount and CMI's transaction id", () => {
    expect(readCmiCallback(cfg, callback())).toEqual({ kind: "approved", oid: "C-2026-0003-1", amountC: 127500, transId: "26111812345" });
  });

  test("a changed amount or a wrong key breaks the signature", () => {
    expect(readCmiCallback(cfg, { ...callback(), amount: "1.00" })).toEqual({ kind: "bad_signature" });
    expect(readCmiCallback({ ...cfg, storeKey: "other" }, callback())).toEqual({ kind: "bad_signature" });
    expect(readCmiCallback(cfg, { ...callback(), HASH: "" })).toEqual({ kind: "bad_signature" });
  });

  test("a signed call for another merchant is refused", () => {
    expect(readCmiCallback(cfg, callback({ clientid: "999" }))).toEqual({ kind: "bad_signature" });
  });

  test("a refused card is a decline, not a payment", () => {
    expect(readCmiCallback(cfg, callback({ ProcReturnCode: "05", Response: "Declined" }))).toEqual({ kind: "declined", oid: "C-2026-0003-1" });
  });
});
