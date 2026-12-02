import "server-only";
import { callJson, fetchPicture } from "../http";
import { type Aspect, AIError, type ImageAI, type Picture } from "../types";

/**
 * Higgsfield: image editing models behind one queue API. A request is queued, then its
 * status is read until it is done. Reference photos must sit at a public address: the
 * studio's photos already do (products bucket); any other picture is uploaded first.
 * Keys: HIGGSFIELD_API_KEY_ID and HIGGSFIELD_API_KEY_SECRET. Model: HIGGSFIELD_MODEL.
 */
export const HIGGSFIELD_DEFAULT = "alibaba/qwen-image-3/edit";
const BASE = "https://api.higgsfield.ai";

const auth = () => ({ Authorization: `Key ${process.env.HIGGSFIELD_API_KEY_ID}:${process.env.HIGGSFIELD_API_KEY_SECRET}` });

/** Higgsfield has no 4:5; 3:4 is the closest portrait frame */
const ASPECT: Record<Aspect, string> = { "1:1": "1:1", "4:5": "3:4", "3:4": "3:4", "2:3": "2:3", "16:9": "16:9", "9:16": "9:16" };

type Queued = { request_id?: string; status_url?: string; status?: string };
type Status = { status?: string; images?: { url?: string }[]; error?: string };

async function publicUrl(p: Picture): Promise<string> {
  if (p.url?.startsWith("https://")) return p.url;
  const up = await callJson<{ public_url?: string; upload_url?: string; upload_headers?: Record<string, string> }>("higgsfield", `${BASE}/files/generate-upload-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth() },
    body: JSON.stringify({ content_type: p.mime }),
  });
  if (!up.upload_url || !up.public_url) throw new AIError("higgsfield", "no upload address");
  const put = await fetch(up.upload_url, { method: "PUT", headers: { "Content-Type": p.mime, ...(up.upload_headers ?? {}) }, body: Buffer.from(p.bytes), signal: AbortSignal.timeout(60_000) }).catch(() => null);
  if (!put?.ok) throw new AIError("higgsfield", `photo upload failed (${put?.status ?? "network"})`, true);
  return up.public_url;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function higgsfieldImage(model = process.env.HIGGSFIELD_MODEL || HIGGSFIELD_DEFAULT, waitMs = 240_000): ImageAI {
  return {
    id: "higgsfield",
    model,
    async edit({ prompt, refs, aspect }) {
      const image_urls = await Promise.all(refs.slice(0, 3).map(publicUrl));
      const q = await callJson<Queued>("higgsfield", `${BASE}/${model.replace(/^\/+/, "")}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...auth() },
        body: JSON.stringify({ prompt, image_urls, aspect_ratio: ASPECT[aspect], resolution: "2k" }),
      });
      const statusUrl = q.status_url ?? (q.request_id ? `${BASE}/requests/${q.request_id}/status` : null);
      if (!statusUrl) throw new AIError("higgsfield", "request was not queued", true);
      const end = Date.now() + waitMs;
      for (let delay = 2000; Date.now() < end; delay = Math.min(delay * 1.5, 8000)) {
        await sleep(delay);
        const s = await callJson<Status>("higgsfield", statusUrl, { headers: auth() }, 30_000);
        switch (s.status) {
          case "completed": {
            const url = s.images?.[0]?.url;
            if (!url) throw new AIError("higgsfield", "finished without an image");
            return fetchPicture("higgsfield", url);
          }
          case "failed": throw new AIError("higgsfield", `failed${s.error ? `: ${String(s.error).slice(0, 160)}` : ""}`, true);
          case "nsfw": throw new AIError("higgsfield", "refused by the content filter");
          case "canceled": throw new AIError("higgsfield", "cancelled");
        }
      }
      throw new AIError("higgsfield", "still running after 4 minutes", true);
    },
  };
}
