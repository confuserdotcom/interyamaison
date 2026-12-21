/**
 * The cloud backend: Google Gemini image editing, used when the local GPU cannot answer.
 * Same request and default model as the site's adapter (lib/ai/providers/gemini.ts), so a
 * picture made here and one made by the admin look alike. Key: GEMINI_API_KEY.
 */
import { GenError } from "./engine.mjs";

export const GEMINI_IMAGE_DEFAULT = "gemini-nano-banana-2.1";
const BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const RETRY = new Set([408, 429, 500, 502, 503, 504]);

/**
 * @param {{ key?: string, model?: string, fetchImpl?: typeof fetch, timeoutMs?: number }} o
 * @returns {import("./engine.mjs").Backend}
 */
export function geminiBackend(o) {
  const model = o.model || GEMINI_IMAGE_DEFAULT;
  const f = o.fetchImpl ?? fetch;
  return {
    id: "gemini",
    model,
    ready: async () => (o.key ? { ok: true } : { ok: false, why: "GEMINI_API_KEY is not set" }),
    async edit({ prompt, refs, aspect }) {
      let res;
      try {
        res = await f(`${BASE}/${encodeURIComponent(model)}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": o.key ?? "" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [...refs.map((p) => ({ inline_data: { mime_type: p.mime, data: Buffer.from(p.bytes).toString("base64") } })), { text: prompt }] }],
            generationConfig: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio: aspect, ...(model.startsWith("gemini-2.5") ? {} : { imageSize: "2K" }) } },
          }),
          signal: AbortSignal.timeout(o.timeoutMs ?? 240_000),
        });
      } catch (e) {
        throw new GenError("gemini", e?.name === "TimeoutError" ? "no answer in time" : "network error", true);
      }
      const text = await res.text();
      if (!res.ok) throw new GenError("gemini", `${res.status} ${short(text)}`, RETRY.has(res.status));
      const r = JSON.parse(text);
      if (r.promptFeedback?.blockReason) throw new GenError("gemini", `refused: ${r.promptFeedback.blockReason}`);
      const parts = r.candidates?.[0]?.content?.parts ?? [];
      const img = parts.find((p) => p.inlineData?.data || p.inline_data?.data);
      const data = img?.inlineData?.data ?? img?.inline_data?.data;
      if (!data) throw new GenError("gemini", `no picture in the answer (${r.candidates?.[0]?.finishReason ?? "refused, or the prompt needs rewording"})`);
      return { bytes: new Uint8Array(Buffer.from(data, "base64")), mime: img.inlineData?.mimeType ?? img.inline_data?.mime_type ?? "image/png" };
    },
  };
}

function short(body) {
  try {
    return String(JSON.parse(body)?.error?.message ?? body).slice(0, 200);
  } catch {
    return body.slice(0, 200);
  }
}
