// What the server accepts from a browser as an order. Server only: the checkout page checks its
// fields with the same limits, from checkoutFields.ts.
import { z } from "zod";
import { ADDRESS_MAX, CITY, EMAIL_MAX, NAME, PHONE } from "./checkoutFields";
import { paymentIds } from "./settings";

export const lineSchema = z.object({
  id: z.string().max(64),
  kind: z.enum(["product", "custom"]),
  slug: z.string().max(80).optional(),
  variant: z.string().max(40).optional(),
  finish: z.string().max(40).optional(),
  choices: z.record(z.string().max(40), z.string().max(40)).refine((c) => Object.keys(c).length <= 12).optional(),
  config: z.object({ type: z.enum(["mirror", "neon", "art", "wood", "wallpaper"]), query: z.string().max(600) }).optional(),
  // checked by priceLine (readDesign): a design that does not hold is left out, it never refuses an order
  design: z.unknown().optional(),
  upload: z.string().max(400).optional(),
  title: z.string().max(120),
  detail: z.string().max(400),
  image: z.string().max(400).optional(),
  qty: z.number().int().min(1).max(20),
  unit: z.number().min(0),
  estimate: z.boolean(),
  madeToOrder: z.boolean(),
  fragile: z.boolean(),
});

export const checkoutSchema = z.object({
  lines: z.array(lineSchema).min(1).max(30),
  name: z.string().trim().min(NAME.min).max(NAME.max),
  phone: z.string().trim().regex(PHONE),
  email: z.union([z.literal(""), z.string().trim().email().max(EMAIL_MAX)]).optional(),
  city: z.string().trim().min(CITY.min).max(CITY.max),
  address: z.string().trim().max(ADDRESS_MAX).optional(),
  zone: z.string().max(20),
  payment: z.enum(paymentIds),
  note: z.string().trim().max(800).optional(),
  lang: z.enum(["fr", "en"]),
  /** a promotion code the visitor typed (ADR 0006); checked on the server, ignored when unknown */
  code: z.string().trim().max(24).optional(),
  /** a hidden field people never fill; bots do */
  website: z.string().max(0).optional(),
  /** one per attempt, made by the checkout: the same attempt sent twice is stored once (CON-393) */
  key: z.string().uuid().optional(),
  /** the total the checkout was showing, in dirhams: never priced from, only compared (see wentUp) */
  seen: z.number().min(0).optional(),
});
export type Checkout = z.infer<typeof checkoutSchema>;
