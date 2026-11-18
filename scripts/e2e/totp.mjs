// RFC 6238 six-digit code, so the browser test can pass the manager's two-step login.
import { createHmac } from "node:crypto";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const decode = (s) => {
  let bits = "";
  for (const c of s.replace(/=+$/, "").toUpperCase()) bits += B32.indexOf(c).toString(2).padStart(5, "0");
  return Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
};

export function totp(secret, now = Date.now()) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30000)));
  const h = createHmac("sha1", decode(secret)).update(counter).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}

// RFC 6238 test vector (SHA-1, T=59 s): 94287082 → last 6 digits 287082
if (process.argv[1]?.endsWith("totp.mjs")) {
  const ok = totp("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 59000) === "287082";
  console.log(ok ? "totp ok" : "totp WRONG"); process.exit(ok ? 0 : 1);
}
