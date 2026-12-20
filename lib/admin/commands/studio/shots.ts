import { z } from "zod";
import { imageAI } from "@/lib/ai/index";
import { runJob } from "@/lib/ai/jobs";
import { fr } from "@/lib/admin/i18n/core";
import { command } from "../types";

export type ShotStatus = { id: string; status: "queued" | "running" | "done" | "failed"; url?: string; error?: string; provider?: string };

/**
 * Queues one studio picture and answers at once; the picture is made after the answer is sent, by
 * `runJob` through `ctx.after` (and by the hourly sweep if this server stops first), whoever asked.
 * Rung "tap": each picture is paid for by the image key.
 */
export const queueShot = command<{ source: string; prompt: string; angle: string }, { job: string }>({
  name: "studio.queue_shot",
  cap: "sales.write",
  rung: "tap",
  label: { fr: "Demander une photo au studio", en: "Ask the studio for a photo" },
  input: z.object({ source: z.string().max(2000), prompt: z.string().max(20_000), angle: z.string().max(2000) }),
  async run(ctx, { source, prompt, angle }) {
    if (!imageAI()) return { ok: false, invalid: fr("Aucune clé d’images : copiez le prompt dans votre outil d’images.") };
    if (!source.startsWith("https://") && !source.startsWith("http://")) return { ok: false, invalid: fr("La photo de départ n’a pas été enregistrée : rechargez-la.") };
    const p = prompt.trim().slice(0, 6000);
    if (!p) return { ok: false, invalid: fr("Prompt vide.") };
    const { data, error } = await ctx.sb.from("ai_jobs").insert({ kind: "studio_shot", input: { prompt: p, source, angle: angle.slice(0, 120) }, created_by: ctx.staff!.id }).select("id").single();
    if (error || !data) {
      console.error("queueShot", error?.message);
      return { ok: false, failed: fr("File d’attente indisponible. Réessayez dans un moment.") };
    }
    ctx.after(() => runJob(data.id));
    return { ok: true, value: { job: data.id } };
  },
});

/** the state of up to 20 studio pictures; one indexed read */
export const shotStatus = command<{ ids: string[] }, ShotStatus[]>({
  name: "studio.shot_status",
  cap: "sales.write",
  rung: "read",
  label: { fr: "Où en sont les photos du studio", en: "How the studio photos are coming along" },
  input: z.object({ ids: z.array(z.string()).max(200) }),
  async run(ctx, { ids }) {
    const list = ids.filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 20);
    if (!list.length) return { ok: true, value: [] };
    const { data } = await ctx.sb.from("ai_jobs").select("id, status, result_url, error, provider").in("id", list);
    return { ok: true, value: (data ?? []).map((j) => ({ id: j.id, status: j.status as ShotStatus["status"], url: j.result_url ?? undefined, error: j.error ?? undefined, provider: j.provider ?? undefined })) };
  },
});
