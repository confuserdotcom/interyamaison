import "server-only";
import { randomUUID } from "node:crypto";
import type { Database } from "@/lib/db/types";
import { checksFor } from "@/lib/requests/cutfile";
import { BUCKET, EXTS, MAX_BYTES, MAX_FILES, extOf, extOfPath, filePath, sniff } from "@/lib/requests/files";
import type { UploadedFile } from "@/lib/requests/parse";
import { supabaseService } from "@/lib/supabase/service";
import { takeRate } from "./rateLimit";

/*
 * The private bucket of plans, photos and cutting files sent with a request.
 *
 * The gate: the visitor who sends them is not signed in. prepareSlots() limits the links per
 * address and picks every path itself; claimFiles() takes paths parseRequest() has checked and
 * keeps only files whose bytes match their type. The links to look at them are for the request's
 * page in the admin, with rows read with the person's own client.
 */

export type Slot = { path: string; url: string; mime: string };
export type PrepareResult = { ok: true; slots: Slot[] } | { ok: false; error: "invalid" | "rate" | "off" | "failed" };

/**
 * One signed upload link per file the visitor picked, all in a fresh random
 * folder. The browser sends the bytes straight to storage (server functions
 * refuse big bodies); nothing is kept until a request claims the folder.
 */
export async function prepareSlots(files: { name: string; size: number }[], ipKey: string | null): Promise<PrepareResult> {
  if (!Array.isArray(files) || !files.length || files.length > MAX_FILES) return { ok: false, error: "invalid" };
  const exts = files.map((f) => (typeof f?.name === "string" ? extOf(f.name) : null));
  const sizes = files.map((f) => (typeof f?.size === "number" ? f.size : 0));
  if (exts.some((e) => !e) || sizes.some((s) => s <= 0 || s > MAX_BYTES)) return { ok: false, error: "invalid" };

  if (ipKey) {
    const allowed = await takeRate(`upload:${ipKey}`, 10).catch(() => null);
    if (allowed === null) return { ok: false, error: "failed" };
    if (!allowed) return { ok: false, error: "rate" };
  }

  const sb = supabaseService();
  const folder = randomUUID();
  const slots: Slot[] = [];
  for (const [i, ext] of exts.entries()) {
    const path = filePath(folder, i, ext!);
    const { data, error } = await sb.storage.from(BUCKET).createSignedUploadUrl(path);
    if (error || !data) return { ok: false, error: "failed" };
    slots.push({ path, url: data.signedUrl, mime: EXTS[ext!].mime });
  }
  return { ok: true, slots };
}

/**
 * Attach the uploaded files to the saved request: each one is read back,
 * its first bytes must match its extension, and the read-only checks are
 * stored with it. A missing or mismatched file is dropped (and deleted);
 * it never fails the request.
 */
export async function claimFiles(requestId: string, files: UploadedFile[]): Promise<number> {
  const sb = supabaseService();
  let kept = 0;
  for (const f of files) {
    const ext = extOfPath(f.path);
    const { data: blob, error } = await sb.storage.from(BUCKET).download(f.path);
    if (error || !blob) continue;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_BYTES || !sniff(bytes, ext)) {
      await sb.storage.from(BUCKET).remove([f.path]);
      continue;
    }
    const kind = EXTS[ext].kind;
    const checks = checksFor(kind, bytes);
    const { error: e } = await sb.from("request_files").insert({
      request_id: requestId, path: f.path, name: f.name, kind, mime: EXTS[ext].mime, size: bytes.length,
      checks: checks as unknown as Database["public"]["Tables"]["request_files"]["Insert"]["checks"],
    });
    if (e) console.error("[request] file not kept", e.code, e.message);
    else kept++;
  }
  return kept;
}

/** links last an hour: long enough to look, short enough not to travel */
const TTL = 3600;

/** for each file a link to download it under its own name, and one to look at it (a DXF has none: a browser cannot show it) */
export async function requestFileLinks(files: { path: string; name: string; kind: string }[]): Promise<{ view: Map<string, string>; downloads: (string | null)[] }> {
  const store = supabaseService().storage.from(BUCKET);
  const [views, downloads] = await Promise.all([
    store.createSignedUrls(files.filter((f) => f.kind !== "dxf").map((f) => f.path), TTL).then((r) => r.data ?? [], () => []),
    Promise.all(files.map((f) => store.createSignedUrl(f.path, TTL, { download: f.name }).then((r) => r.data?.signedUrl ?? null, () => null))),
  ]);
  const view = new Map<string, string>();
  for (const v of views) if (v.path && v.signedUrl) view.set(v.path, v.signedUrl);
  return { view, downloads };
}

/** the text of a drawing (DXF), to draw its preview; null when the file is missing */
export async function readRequestDrawing(path: string): Promise<string | null> {
  const { data } = await supabaseService().storage.from(BUCKET).download(path);
  return data ? data.text() : null;
}
