import { randomUUID } from "node:crypto";

/**
 * CON-394: a key the browser keeps, so the order and lead limits count one phone,
 * not every phone behind the same mobile-network address (carrier-grade NAT).
 *
 * It is a random id in an httpOnly cookie, set by the server the first time a
 * form is sent. It says nothing about the visitor and is only ever stored hashed
 * (ipHash), inside a rate-limit key. A script that throws the cookie away gets a
 * new key each time, which is why the per-address limit stays (a higher one).
 */
export const DEVICE_COOKIE = "iy_dev";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Jar = {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, opts: { httpOnly: boolean; sameSite: "lax"; secure: boolean; path: string; maxAge: number }): unknown;
};

/** the browser's key; a missing or malformed one is replaced and sent back as a cookie */
export function deviceKey(jar: Jar): string {
  const have = jar.get(DEVICE_COOKIE)?.value;
  if (have && UUID.test(have)) return have;
  const fresh = randomUUID();
  try {
    jar.set(DEVICE_COOKIE, fresh, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365,
    });
  } catch {
    // outside a server action or route the cookie can't be set: the key still counts this one try
  }
  return fresh;
}
