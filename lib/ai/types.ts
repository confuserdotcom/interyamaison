import type { z } from "zod";
import { IntegrationError } from "@/lib/integrations/types";

/**
 * The two jobs the site asks of an AI, whatever company does them. Each provider file in
 * lib/ai/providers/ turns these into its own API; nothing else in the code knows which one
 * answered. See docs/ai.md.
 */

/** an image going in or coming out; `url` is set when it already sits at a public address */
export type Picture = { bytes: Uint8Array; mime: string; url?: string };

/** the frame of a studio photo; the catalogue uses 4:5 (portrait) */
export type Aspect = "1:1" | "4:5" | "3:4" | "2:3" | "16:9" | "9:16";

export type JsonAsk<T> = {
  /** a short name for the answer's shape, used by providers that want one */
  name: string;
  system?: string;
  prompt: string;
  images?: Picture[];
  schema: z.ZodType<T>;
  maxTokens?: number;
};

export type WriteAsk = { system?: string; prompt: string; maxTokens?: number };

/** reads text and photos, writes text or a JSON answer that matches a schema */
export interface TextAI {
  id: TextProviderId;
  model: string;
  json<T>(ask: JsonAsk<T>): Promise<T>;
  write(ask: WriteAsk): Promise<string>;
}

/** makes a new photo from one or more reference photos and an instruction */
export interface ImageAI {
  id: ImageProviderId;
  model: string;
  edit(ask: { prompt: string; refs: Picture[]; aspect: Aspect }): Promise<Picture>;
}

export type TextProviderId = "anthropic" | "openai" | "gemini";
export type ImageProviderId = "gemini" | "openai" | "higgsfield";

/**
 * A provider refused or failed. `retry` is true when trying again later may work
 * (rate limit, overload, time-out), false when it will not (bad key, refused content).
 */
export class AIError extends IntegrationError {
  constructor(service: string, message: string, public retry = false) {
    super(service, message);
    this.name = "AIError";
  }
}
