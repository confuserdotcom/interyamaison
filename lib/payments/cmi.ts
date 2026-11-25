import { createHash } from "node:crypto";

/**
 * Card payment through CMI (Centre Monétique Interbancaire), the Moroccan
 * card gateway, in "3D_PAY_HOSTING" mode: the customer types the card on
 * CMI's page, never ours. Needs CMI_CLIENT_ID and CMI_STORE_KEY; CMI_GATEWAY
 * defaults to the test platform until the account is live.
 */
export const CMI_TEST = "https://testpayment.cmi.co.ma/fim/est3Dgate";

export const cmiConfig = () => {
  const clientid = process.env.CMI_CLIENT_ID, storeKey = process.env.CMI_STORE_KEY;
  return clientid && storeKey ? { clientid, storeKey, gateway: process.env.CMI_GATEWAY || CMI_TEST } : null;
};

const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/\|/g, "\\|");

/** CMI "ver3" hash: every field sorted by name (case-insensitive), escaped, joined by |, then the store key */
export function cmiHash(fields: Record<string, string>, storeKey: string) {
  const names = Object.keys(fields).filter((k) => !["hash", "encoding"].includes(k.toLowerCase())).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  const plain = [...names.map((k) => esc(fields[k] ?? "")), esc(storeKey)].join("|");
  return createHash("sha512").update(plain, "utf8").digest("base64");
}

export type CmiOrder = { ref: string; amount: number; email?: string; name: string; phone: string; lang: "fr" | "en"; base: string };

/** the hidden form the browser posts to CMI */
export function cmiForm(o: CmiOrder, cfg = cmiConfig()) {
  if (!cfg) return null;
  const fields: Record<string, string> = {
    clientid: cfg.clientid,
    amount: o.amount.toFixed(2),
    currency: "504", // MAD
    oid: o.ref,
    okUrl: `${o.base}/${o.lang}/commande/${o.ref}?paye=1`,
    failUrl: `${o.base}/${o.lang}/commande/${o.ref}?paye=0`,
    callbackUrl: `${o.base}/api/payments/cmi`,
    shopurl: `${o.base}/${o.lang}`,
    TranType: "PreAuth",
    storetype: "3D_PAY_HOSTING",
    hashAlgorithm: "ver3",
    lang: o.lang,
    rnd: `${Date.now()}`,
    encoding: "UTF-8",
    BillToName: o.name,
    email: o.email || "",
    tel: o.phone,
    AutoRedirect: "true",
  };
  fields.hash = cmiHash(fields, cfg.storeKey);
  return { action: cfg.gateway, fields };
}

/** checks the server-to-server answer from CMI; true only for a genuine approval */
export function cmiVerify(posted: Record<string, string>, storeKey: string) {
  const { HASH, hash, ...rest } = posted;
  const given = hash ?? HASH;
  if (!given) return { valid: false, approved: false };
  const valid = cmiHash(rest, storeKey) === given;
  return { valid, approved: valid && posted.ProcReturnCode === "00" && posted.Response === "Approved" };
}
