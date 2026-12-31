/**
 * The checkout's contact fields, checked in the browser with the very limits the server applies
 * (orderSchema.ts reads them from here), so a field the page accepts is never refused after sending
 * (CON-225). Written out rather than through zod, which a phone would have to download for five fields.
 */
export type ContactField = "name" | "phone" | "email" | "city" | "address";
const CONTACT: ContactField[] = ["name", "phone", "email", "city", "address"];

export const NAME = { min: 2, max: 80 }, CITY = { min: 2, max: 60 }, ADDRESS_MAX = 240, EMAIL_MAX = 120;
export const PHONE = /^\+?[\d\s.-]{8,20}$/;
/** zod's own e-mail rule, which the server uses; a test holds the two together */
export const EMAIL = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;

const within = (v: string, { min, max }: { min: number; max: number }) => v.length >= min && v.length <= max;
const OK: Record<ContactField, (v: string) => boolean> = {
  name: (v) => within(v.trim(), NAME),
  phone: (v) => PHONE.test(v.trim()),
  email: (v) => v === "" || (EMAIL.test(v.trim()) && v.trim().length <= EMAIL_MAX),
  city: (v) => within(v.trim(), CITY),
  address: (v) => v.trim().length <= ADDRESS_MAX,
};
export const fieldOk = (f: ContactField, v: string) => OK[f](v);

export function contactErrors(v: Record<ContactField, string>): Partial<Record<ContactField, true>> {
  return Object.fromEntries(CONTACT.filter((f) => !fieldOk(f, v[f])).map((f) => [f, true]));
}

/**
 * A returning client finds their details filled in, on this device only (localStorage, written
 * after an order is placed, cleared by "Not you?"). Name, phone, city and address: never the
 * e-mail or the note. `v` lets a later shape ignore what an older one kept.
 */
export const RETURNING = "interya-client";
export type Returning = { name: string; phone: string; city: string; address: string };

export const returningJson = (r: Returning) =>
  JSON.stringify({ v: 1, name: r.name.trim(), phone: r.phone.trim(), city: r.city.trim(), address: r.address.trim() });

export function readReturning(raw: string | null): Returning | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Record<string, unknown> | null;
    if (!p || p.v !== 1) return null;
    const out = {} as Returning;
    for (const f of ["name", "phone", "city", "address"] as const) {
      const v = p[f];
      if (typeof v !== "string" || !fieldOk(f, v)) return null;
      out[f] = v.trim();
    }
    return out;
  } catch {
    return null;
  }
}
