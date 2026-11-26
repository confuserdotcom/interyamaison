import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * CMI (Centre Monétique Interbancaire) card payments, "3D Pay Hosting": the
 * client's browser posts a signed form to CMI's page, pays there, and CMI calls
 * our server back with a signed message. Signature "ver3": every field but
 * hash and encoding, sorted by name (natural order, case ignored), values
 * trimmed and escaped (\ and |), joined with |, then | and the store key;
 * SHA-512, in base64. Check against the merchant kit CMI sends with the account.
 */

export type CmiConfig = { clientId: string; storeKey: string; gateway: string };

/** the keys from the environment, or null: card payment then stays off */
export function cmiConfig(env: Record<string, string | undefined> = process.env): CmiConfig | null {
  const clientId = env.CMI_CLIENT_ID?.trim(), storeKey = env.CMI_STORE_KEY?.trim(), gateway = env.CMI_GATEWAY_URL?.trim();
  if (!clientId || !storeKey || !gateway || !/^https:\/\/[a-z0-9.-]+\.cmi\.co\.ma\//i.test(gateway)) return null;
  return { clientId, storeKey, gateway };
}

const escape = (v: string) => v.replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
const byName = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });

export function cmiHash(fields: Record<string, string>, storeKey: string): string {
  const keys = Object.keys(fields).filter((k) => !["hash", "encoding"].includes(k.toLowerCase())).sort(byName);
  const plain = [...keys.map((k) => escape(String(fields[k] ?? "").trim())), escape(storeKey)].join("|");
  return createHash("sha512").update(plain, "utf8").digest("base64");
}

/** centimes as CMI writes amounts: 1275.00 */
export const cmiAmount = (c: number) => `${Math.floor(c / 100)}.${String(c % 100).padStart(2, "0")}`;

/** CMI's amount back to centimes, or null; read as text, never as a float */
export function parseCmiAmount(v: string | undefined): number | null {
  const m = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec((v ?? "").trim());
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0")) : null;
}

export type PayForm = {
  oid: string;
  amountC: number;
  lang: string;
  client: { name: string; email: string | null; phone: string | null };
  /** absolute URLs on this site */
  urls: { ok: string; fail: string; callback: string; shop: string };
};

/** the hidden fields of the form the client's browser posts to CMI */
export function cmiForm(cfg: CmiConfig, p: PayForm, rnd = randomBytes(10).toString("hex")): { action: string; fields: Record<string, string> } {
  const fields: Record<string, string> = {
    clientid: cfg.clientId,
    storetype: "3D_PAY_HOSTING",
    // reserved first, taken only when our server answers ACTION=POSTAUTH: no recording, no charge
    TranType: "PreAuth",
    amount: cmiAmount(p.amountC),
    currency: "504",
    oid: p.oid,
    okUrl: p.urls.ok,
    failUrl: p.urls.fail,
    callbackUrl: p.urls.callback,
    shopurl: p.urls.shop,
    lang: p.lang === "en" ? "en" : "fr",
    rnd,
    hashAlgorithm: "ver3",
    encoding: "UTF-8",
    BillToName: p.client.name.slice(0, 60),
    email: p.client.email ?? "",
    tel: p.client.phone ?? "",
    CallbackResponse: "true",
    AutoRedirect: "true",
    refreshtime: "5",
  };
  return { action: cfg.gateway, fields: { ...fields, HASH: cmiHash(fields, cfg.storeKey) } };
}

function sameHash(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export type CmiResult =
  | { kind: "bad_signature" }
  | { kind: "declined"; oid: string }
  | { kind: "approved"; oid: string; amountC: number; transId: string };

/** what CMI's call says, once its signature is checked */
export function readCmiCallback(cfg: CmiConfig, body: Record<string, string>): CmiResult {
  const given = body.HASH ?? body.hash ?? "";
  if (!given || !sameHash(cmiHash(body, cfg.storeKey), given) || body.clientid !== cfg.clientId) return { kind: "bad_signature" };
  const oid = body.oid ?? body.ReturnOid ?? "";
  const amountC = parseCmiAmount(body.amount);
  if (body.ProcReturnCode === "00" && body.Response === "Approved" && amountC !== null && body.TransId && oid) {
    return { kind: "approved", oid, amountC, transId: body.TransId };
  }
  return { kind: "declined", oid };
}

/** CMI reads our answer: POSTAUTH takes the money; APPROVED acknowledges a decline; FAILURE takes nothing */
export const CMI_ANSWER = { capture: "ACTION=POSTAUTH", ack: "APPROVED", refuse: "FAILURE" } as const;
