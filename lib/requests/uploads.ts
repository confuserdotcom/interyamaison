import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { checksFor } from "./cutfile";
import { BUCKET, EXTS, MAX_BYTES, MAX_FILES, extOf, extOfPath, filePath, sniff } from "./files";
import type { UploadedFile } from "./parse";

type Service = SupabaseClient<Database>;
export type Slot = { path: string; url: string; mime: string };
export type PrepareResult = { ok: true; slots: Slot[] } | { ok: false; error: "invalid" | "rate" | "off" | "failed" };

/**
 * One signed upload link per file the visitor picked, all in a fresh random
 * folder. The browser sends the bytes straight to storage (server functions
 * refuse big bodies); nothing is kept until a request claims the folder.
 */
export async function prepareSlots(sb: Service, files: { name: string; size: number }[], ipKey: string | null): Promise<PrepareResult> {
  if (!Array.isArray(files) || !files.length || files.length > MAX_FILES) return { ok: false, error: "invalid" };
  const exts = files.map((f) => (typeof f?.name === "string" ? extOf(f.name) : null));
  const sizes = files.map((f) => (typeof f?.size === "number" ? f.size : 0));
  if (exts.some((e) => !e) || sizes.some((s) => s <= 0 || s > MAX_BYTES)) return { ok: false, error: "invalid" };

  if (ipKey) {
    const { data: allowed, error } = await sb.rpc("take_rate_limit", { p_key: `upload:${ipKey}`, p_max: 10, p_window: "1 hour" });
    if (error) return { ok: false, error: "failed" };
    if (!allowed) return { ok: false, error: "rate" };
  }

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
export async function claimFiles(sb: Service, requestId: string, files: UploadedFile[]): Promise<number> {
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
