import "server-only";
import { randomUUID } from "node:crypto";
import { supabaseService } from "@/lib/supabase/service";

/** the private bucket for workshop and delivery photos (made by the production migration) */
export const BUCKET = "work";
/** links to a photo last an hour: long enough to look, short enough not to travel */
const TTL = 3600;

/** where a new photo of this order goes; the name is random, so it can't be guessed */
export const photoPath = (orderId: string) => `orders/${orderId}/${randomUUID()}.jpg`;
/** a client's signature on delivery: a PNG, drawn on the phone */
export const signaturePath = (orderId: string) => `orders/${orderId}/${randomUUID()}.png`;

/** a one-time link the phone uploads straight to (Vercel functions refuse bodies over 4.5 MB) */
export async function uploadLink(path: string): Promise<{ url: string } | null> {
  const { data, error } = await supabaseService().storage.from(BUCKET).createSignedUploadUrl(path);
  return error || !data ? null : { url: data.signedUrl };
}

/** short-lived links to show photos; a missing file is left out */
export async function viewLinks(paths: string[]): Promise<Map<string, string>> {
  if (!paths.length) return new Map();
  try {
    const { data } = await supabaseService().storage.from(BUCKET).createSignedUrls(paths, TTL);
    const out = new Map<string, string>();
    for (const d of data ?? []) if (d.path && d.signedUrl) out.set(d.path, d.signedUrl);
    return out;
  } catch {
    return new Map();
  }
}
