import "server-only";
import { z } from "zod";
import { callJson, dataUrl, fromBase64 } from "../http";
import { type Aspect, AIError, type ImageAI, type JsonAsk, type TextAI, type WriteAsk } from "../types";

/**
 * OpenAI: text (chat completions with a JSON schema) and images (images/edits).
 * Key: OPENAI_API_KEY. Models: OPENAI_TEXT_MODEL, OPENAI_IMAGE_MODEL.
 */
export const OPENAI_TEXT_DEFAULT = "gpt-6.2-sol";
export const OPENAI_IMAGE_DEFAULT = "gpt-image-2";
const BASE = "https://api.openai.com/v1";

const headers = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` });

type Chat = { choices?: { message?: { content?: string | null; refusal?: string | null } }[] };

function answer(r: Chat): string {
  const m = r.choices?.[0]?.message;
  if (m?.refusal) throw new AIError("openai", `refused: ${m.refusal.slice(0, 160)}`);
  const text = m?.content?.trim();
  if (!text) throw new AIError("openai", "empty answer", true);
  return text;
}

/** JSON Schema for the request: OpenAI wants a plain object schema without the $schema line */
export function jsonSchema(schema: z.ZodType): Record<string, unknown> {
  const out = { ...(z.toJSONSchema(schema) as Record<string, unknown>) };
  delete out.$schema;
  return out;
}

export function openaiText(model = process.env.OPENAI_TEXT_MODEL || OPENAI_TEXT_DEFAULT): TextAI {
  const chat = (body: object) => callJson<Chat>("openai", `${BASE}/chat/completions`, { method: "POST", headers: headers(), body: JSON.stringify({ model, ...body }) }, 90_000);
  const system = (s?: string) => (s ? [{ role: "system", content: s }] : []);
  return {
    id: "openai",
    model,
    async json<T>(ask: JsonAsk<T>): Promise<T> {
      const r = await chat({
        max_completion_tokens: ask.maxTokens ?? 8000,
        response_format: { type: "json_schema", json_schema: { name: ask.name, schema: jsonSchema(ask.schema), strict: true } },
        messages: [...system(ask.system), { role: "user", content: [
          ...(ask.images ?? []).map((p) => ({ type: "image_url", image_url: { url: dataUrl(p) } })),
          { type: "text", text: ask.prompt },
        ] }],
      });
      try {
        return ask.schema.parse(JSON.parse(answer(r)));
      } catch (e) {
        throw e instanceof AIError ? e : new AIError("openai", "answer did not match the expected shape", true);
      }
    },
    async write(ask: WriteAsk): Promise<string> {
      return answer(await chat({ max_completion_tokens: ask.maxTokens ?? 2000, messages: [...system(ask.system), { role: "user", content: ask.prompt }] }));
    },
  };
}

/** sizes the gpt-image-2 family accepts: any size whose sides divide by 16 */
const SIZE: Record<Aspect, string> = { "1:1": "1024x1024", "4:5": "1024x1280", "3:4": "1056x1408", "2:3": "1024x1536", "16:9": "1536x864", "9:16": "864x1536" };

export function openaiImage(model = process.env.OPENAI_IMAGE_MODEL || OPENAI_IMAGE_DEFAULT): ImageAI {
  return {
    id: "openai",
    model,
    async edit({ prompt, refs, aspect }) {
      const r = await callJson<{ data?: { b64_json?: string }[] }>("openai", `${BASE}/images/edits`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ model, prompt, images: refs.map((p) => ({ image_url: dataUrl(p) })), size: SIZE[aspect], quality: "high", output_format: "jpeg", n: 1 }),
      }, 240_000);
      const b64 = r.data?.[0]?.b64_json;
      if (!b64) throw new AIError("openai", "no image in the answer (refused or empty)");
      return { bytes: fromBase64(b64), mime: "image/jpeg" };
    },
  };
}
