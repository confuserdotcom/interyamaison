import "server-only";
import { z } from "zod";
import { MAX_ATTEMPTS, claimJob, failJob, finishJob, storeJobPicture, waitingJobs } from "@/lib/server/privileged/aiJobs";
import { serviceConfigured } from "@/lib/server/privileged/configured";
import { logService } from "@/lib/server/privileged/serviceLog";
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

const log = (service: string, ok: boolean, detail: Record<string, unknown>) =>
  logService({ service, direction: "out", kind: "image", ok, detail: detail as never });

/** runs one job to its end; never throws */
export async function runJob(id: string): Promise<void> {
  if (!serviceConfigured()) return; // no service key: the job stays queued and the page says so
  const got = await claimJob(id);
  if (!got) return;
  const fail = async (message: string, retry: boolean) => {
    const again = retry && got.attempts < MAX_ATTEMPTS;
    await failJob(id, message, again);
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
    const up = await storeJobPicture(pic);
    if ("error" in up) throw new AIError("storage", up.error, true);
    await finishJob(id, { result_url: up.url, provider: ai.id, model: ai.model });
    await log(ai.id, true, { message: `photo ${input.data.angle ?? ""}`.trim(), model: ai.model, ms: Date.now() - started });
  } catch (e) {
    const retry = e instanceof AIError ? e.retry : true;
    const message = e instanceof Error ? e.message : String(e);
    const again = await fail(message, retry);
    await log(ai.id, false, { message: message.slice(0, 300), model: ai.model, retry: again });
  }
}

/** the cron's sweep: jobs that were queued but never started, or lost mid-way */
export async function drainJobs(limit = 4, budgetMs = 45_000): Promise<{ ran: number }> {
  if (!serviceConfigured()) return { ran: 0 };
  const waiting = await waitingJobs(limit);
  const end = Date.now() + budgetMs;
  let ran = 0;
  for (const id of waiting) {
    if (Date.now() > end) break;
    await runJob(id);
    ran++;
  }
  return { ran };
}
