import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { AIError, type JsonAsk, type TextAI, type WriteAsk } from "../types";
import { toBase64 } from "../http";
import { schemaFailed } from "../stop";

/** Claude: text and photo reading. Key: ANTHROPIC_API_KEY. Model: ANTHROPIC_MODEL. */
export const ANTHROPIC_DEFAULT = "claude-opus-5-6";

type ImageMime = "image/jpeg" | "image/png" | "image/gif" | "image/webp";
const IMAGE_MIMES: ImageMime[] = ["image/jpeg", "image/png", "image/gif", "image/webp"];

let client: Anthropic | null = null;
const sdk = () => (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 90_000 }));

function wrap(e: unknown): AIError {
  if (e instanceof AIError) return e;
  if (e instanceof Anthropic.APIError) return new AIError("anthropic", `${e.status ?? 0} ${e.message.slice(0, 200)}`, e.status === undefined || e.status === 429 || e.status >= 500);
  return new AIError("anthropic", String(e).slice(0, 200), true);
}

export function anthropicText(model = process.env.ANTHROPIC_MODEL || ANTHROPIC_DEFAULT): TextAI {
  return {
    id: "anthropic",
    model,
    async json<T>(ask: JsonAsk<T>): Promise<T> {
      const images = (ask.images ?? []).map((p) => {
        if (!IMAGE_MIMES.includes(p.mime as ImageMime)) throw new AIError("anthropic", `unsupported image ${p.mime}`);
        return { type: "image" as const, source: { type: "base64" as const, media_type: p.mime as ImageMime, data: toBase64(p.bytes) } };
      });
      try {
        const r = await sdk().messages.parse({
          model,
          max_tokens: ask.maxTokens ?? 8000,
          ...(ask.system ? { system: ask.system } : {}),
          output_config: { effort: "low", format: zodOutputFormat(ask.schema as never) },
          messages: [{ role: "user", content: [...images, { type: "text", text: ask.prompt }] }],
        });
        if (schemaFailed(r.stop_reason)) throw new AIError("anthropic", "answer did not match the schema", true);
        if (!r.parsed_output) throw new AIError("anthropic", "no structured answer");
        return ask.schema.parse(r.parsed_output);
      } catch (e) {
        throw wrap(e);
      }
    },
    async write(ask: WriteAsk): Promise<string> {
      try {
        const r = await sdk().messages.create({
          model,
          max_tokens: ask.maxTokens ?? 2000,
          ...(ask.system ? { system: ask.system } : {}),
          output_config: { effort: "low" },
          messages: [{ role: "user", content: ask.prompt }],
        });
        const text = r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
        if (!text) throw new AIError("anthropic", "empty answer", true);
        return text;
      } catch (e) {
        throw wrap(e);
      }
    },
  };
}
