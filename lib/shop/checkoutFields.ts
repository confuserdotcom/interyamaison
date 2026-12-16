import { z } from "zod";
import { checkoutSchema } from "./order";

/**
 * The checkout's contact fields, checked in the browser with the very rules the server applies
 * (checkoutSchema), so a field the page accepts is never refused after sending (CON-225).
 */
export type ContactField = "name" | "phone" | "email" | "city" | "address";
const CONTACT: ContactField[] = ["name", "phone", "email", "city", "address"];

export const fieldOk = (f: ContactField, v: string) => checkoutSchema.shape[f].safeParse(v).success;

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

const kept = z.object({
  v: z.literal(1),
  name: checkoutSchema.shape.name,
  phone: checkoutSchema.shape.phone,
  city: checkoutSchema.shape.city,
  address: z.string().trim().max(240),
});

export const returningJson = (r: Returning) =>
  JSON.stringify({ v: 1, name: r.name.trim(), phone: r.phone.trim(), city: r.city.trim(), address: r.address.trim() });

export function readReturning(raw: string | null): Returning | null {
  if (!raw) return null;
  try {
    const p = kept.safeParse(JSON.parse(raw));
    if (!p.success) return null;
    const { v: _v, ...r } = p.data;
    return r;
  } catch {
    return null;
  }
}
