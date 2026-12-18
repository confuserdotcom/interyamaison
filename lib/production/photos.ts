import "server-only";
import { randomUUID } from "node:crypto";

/** the private bucket for workshop and delivery photos (made by the production migration); read and written in lib/server/privileged/workFiles.ts */
export const BUCKET = "work";

/** where a new photo of this order goes; the name is random, so it can't be guessed */
export const photoPath = (orderId: string) => `orders/${orderId}/${randomUUID()}.jpg`;
/** a client's signature on delivery: a PNG, drawn on the phone */
export const signaturePath = (orderId: string) => `orders/${orderId}/${randomUUID()}.png`;
