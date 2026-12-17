import "server-only";
import { BUCKET } from "@/lib/production/photos";
import { supabaseService } from "@/lib/supabase/service";

/*
 * The private bucket of workshop, visit and delivery photos and of signatures.
 *
 * The gate: the bucket has no storage policy, so only these functions reach it. They take a path,
 * and a path must come from a row the caller was allowed to read (the person's own client and its
 * row-level security, or client_view for a client's link), or be a fresh random one from
 * photoPath() or signaturePath(). Never pass a path that came from a browser.
 */

/** links to a photo last an hour: long enough to look, short enough not to travel */
const TTL = 3600;

const bucket = () => supabaseService().storage.from(BUCKET);

/** a one-time link the phone uploads straight to (Vercel functions refuse bodies over 4.5 MB) */
export async function uploadLink(path: string): Promise<{ url: string } | null> {
  const { data, error } = await bucket().createSignedUploadUrl(path);
  return error || !data ? null : { url: data.signedUrl };
}

/** short-lived links to show photos; a missing file is left out */
export async function viewLinks(paths: string[]): Promise<Map<string, string>> {
  if (!paths.length) return new Map();
  try {
    const { data } = await bucket().createSignedUrls(paths, TTL);
    const out = new Map<string, string>();
    for (const d of data ?? []) if (d.path && d.signedUrl) out.set(d.path, d.signedUrl);
    return out;
  } catch {
    return new Map();
  }
}

/** the file itself, for a PDF or a public copy made on the server; null when it is missing */
export async function readWorkFile(path: string): Promise<Buffer | null> {
  const { data } = await bucket().download(path);
  return data ? Buffer.from(await data.arrayBuffer()) : null;
}
