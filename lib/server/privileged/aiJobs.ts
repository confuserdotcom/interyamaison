import "server-only";
import { supabaseService } from "@/lib/supabase/service";

/*
 * The photo studio's job rows (ai_jobs) and the pictures they make.
 *
 * The gate: a team member behind requireCan("sales.write") queues a row with their own client;
 * only the service role moves it on, so nobody can fake a result. lib/ai/jobs.ts calls these right
 * after that action, or from the cron after its secret was checked.
 */

export const MAX_ATTEMPTS = 3;
/** a job still "running" after this long was lost (the function was stopped); it may be claimed again */
export const STALE_MS = 6 * 60_000;

/** takes the job if nobody else has it; null when another runner got there first */
export async function claimJob(id: string): Promise<{ input: unknown; attempts: number } | null> {
  const db = supabaseService();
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

/** `again` puts the job back in the queue; otherwise it is over */
export async function failJob(id: string, message: string, again: boolean): Promise<void> {
  await supabaseService().from("ai_jobs").update(again
    ? { status: "queued", error: message.slice(0, 500) }
    : { status: "failed", error: message.slice(0, 500), finished_at: new Date().toISOString() }).eq("id", id);
}

export async function finishJob(id: string, r: { result_url: string; provider: string; model: string }): Promise<void> {
  await supabaseService().from("ai_jobs").update({ status: "done", ...r, error: null, finished_at: new Date().toISOString() }).eq("id", id);
}

/** puts a made picture in the public products bucket, under a fresh name; its address, or why not */
export async function storeJobPicture(pic: { bytes: Uint8Array; mime: string }): Promise<{ url: string } | { error: string }> {
  const ext = pic.mime.includes("png") ? "png" : pic.mime.includes("webp") ? "webp" : "jpg";
  const path = `studio/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
  const store = supabaseService().storage.from("products");
  const { error } = await store.upload(path, pic.bytes, { contentType: pic.mime, cacheControl: "31536000" });
  return error ? { error: error.message } : { url: store.getPublicUrl(path).data.publicUrl };
}

/** jobs queued but never started, or lost mid-way, oldest first */
export async function waitingJobs(limit: number): Promise<string[]> {
  const staleBefore = new Date(Date.now() - STALE_MS).toISOString();
  const { data } = await supabaseService().from("ai_jobs").select("id")
    .or(`status.eq.queued,and(status.eq.running,started_at.lt.${staleBefore})`)
    .lt("attempts", MAX_ATTEMPTS).order("created_at").limit(limit);
  return (data ?? []).map((j) => j.id);
}
