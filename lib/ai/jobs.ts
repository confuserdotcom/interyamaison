import "server-only";
import { z } from "zod";
import { supabaseService } from "@/lib/supabase/service";
import { fetchPicture } from "./http";
import { imageAI } from "./index";
import { AIError } from "./types";

/**
 * The background side of the photo studio. A screen queues a row in ai_jobs and returns at
 * once; `runJob` is started right after the response (next/server `after`) and the hourly
 * cron sweeps anything left behind (a crash, a time-out, a deploy). Only the service role
 * moves a job, so a team member can queue work but never fake a result.
 *
 *   queued ──claim──▶ running ──▶ done (result_url)
 *      ▲                 │
 *      └── retryable ────┤ (attempts < MAX)
 *                        └──▶ failed (error)
 */
export const MAX_ATTEMPTS = 3;
/** a job still "running" after this long was lost (the function was stopped); it may be claimed again */
export const STALE_MS = 6 * 60_000;

export const StudioInput = z.object({
  prompt: z.string().min(1).max(6000),
  /** the source photo, already in the public products bucket */
  source: z.string().url().max(600),
  angle: z.string().max(120).optional(),
});
export type StudioInput = z.infer<typeof StudioInput>;

/** only our own bucket is fetched: a row can never make the server download an arbitrary address */
export function ownPhoto(url: string, base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""): boolean {
  if (!base) return false;
  try {
    const u = new URL(url), b = new URL(base);
    return u.origin === b.origin && u.pathname.startsWith("/storage/v1/object/public/products/studio/") && !/\.\.|%2e%2e/i.test(u.pathname);
  } catch {
    return false;
  }
}

type Db = ReturnType<typeof supabaseService>;

/** takes the job if nobody else has it; false when another runner got there first */
async function claim(db: Db, id: string): Promise<{ input: unknown; attempts: number } | null> {
  const { data: j } = await db.from("ai_jobs").select("status, attempts, started_at, input").eq("id", id).maybeSingle();
  if (!j || j.attempts >= MAX_ATTEMPTS) return null;
  const stale = j.status === "running" && (!j.started_at || Date.now() - new Date(j.started_at).getTime() > STALE_MS);
  if (j.status !== "queued" && !stale) return null;
  // the attempts value works as a lock: two runners racing for the same row cannot both match it
  const { data } = await db.from("ai_jobs")
    .update({ status: "running", attempts: j.attempts + 1, started_at: new Date().toISOString(), error: null })
    .eq("id", id).eq("attempts", j.attempts).in("status", ["queued", "running"])
    .select("id").maybeSingle();
  return data ? { input: j.input, attempts: j.attempts + 1 } : null;
}

async function log(db: Db, service: string, ok: boolean, detail: Record<string, unknown>) {
  await db.from("integration_events").insert({ service, direction: "out", kind: "image", ok, detail: detail as never });
}

/** runs one job to its end; never throws */
export async function runJob(id: string): Promise<void> {
  let db: Db;
  try {
    db = supabaseService();
  } catch {
    return; // no service key: the job stays queued and the page says so
  }
  const got = await claim(db, id);
  if (!got) return;
  const fail = async (message: string, retry: boolean) => {
    const again = retry && got.attempts < MAX_ATTEMPTS;
    await db.from("ai_jobs").update(again
      ? { status: "queued", error: message.slice(0, 500) }
      : { status: "failed", error: message.slice(0, 500), finished_at: new Date().toISOString() }).eq("id", id);
    return again;
  };

  const input = StudioInput.safeParse(got.input);
  if (!input.success || !ownPhoto(input.data.source)) {
    await fail("bad job input", false);
    return;
  }
  const ai = imageAI();
  if (!ai) {
    await fail("Aucune clé d’images : ajoutez GEMINI_API_KEY, HIGGSFIELD_API_KEY_ID + _SECRET ou OPENAI_API_KEY.", false);
    return;
  }
  const started = Date.now();
  try {
    const ref = await fetchPicture("studio", input.data.source);
    const pic = await ai.edit({ prompt: input.data.prompt, refs: [{ ...ref, url: input.data.source }], aspect: "4:5" });
    const ext = pic.mime.includes("png") ? "png" : pic.mime.includes("webp") ? "webp" : "jpg";
    const path = `studio/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
    const up = await db.storage.from("products").upload(path, pic.bytes, { contentType: pic.mime, cacheControl: "31536000" });
    if (up.error) throw new AIError("storage", up.error.message, true);
    const url = db.storage.from("products").getPublicUrl(path).data.publicUrl;
    await db.from("ai_jobs").update({ status: "done", result_url: url, provider: ai.id, model: ai.model, error: null, finished_at: new Date().toISOString() }).eq("id", id);
    await log(db, ai.id, true, { message: `photo ${input.data.angle ?? ""}`.trim(), model: ai.model, ms: Date.now() - started });
  } catch (e) {
    const retry = e instanceof AIError ? e.retry : true;
    const message = e instanceof Error ? e.message : String(e);
    const again = await fail(message, retry);
    await log(db, ai.id, false, { message: message.slice(0, 300), model: ai.model, retry: again });
  }
}

/** the cron's sweep: jobs that were queued but never started, or lost mid-way */
export async function drainJobs(limit = 4, budgetMs = 45_000): Promise<{ ran: number }> {
  let db: Db;
  try {
    db = supabaseService();
  } catch {
    return { ran: 0 };
  }
  const staleBefore = new Date(Date.now() - STALE_MS).toISOString();
  const { data } = await db.from("ai_jobs").select("id")
    .or(`status.eq.queued,and(status.eq.running,started_at.lt.${staleBefore})`)
    .lt("attempts", MAX_ATTEMPTS).order("created_at").limit(limit);
  const end = Date.now() + budgetMs;
  let ran = 0;
  for (const j of data ?? []) {
    if (Date.now() > end) break;
    await runJob(j.id);
    ran++;
  }
  return { ran };
}
