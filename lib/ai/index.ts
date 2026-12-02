import "server-only";
import { pickImage, pickText } from "./pick";
import { anthropicText } from "./providers/anthropic";
import { geminiImage, geminiText } from "./providers/gemini";
import { higgsfieldImage } from "./providers/higgsfield";
import { openaiImage, openaiText } from "./providers/openai";
import type { ImageAI, TextAI } from "./types";

/**
 * The only door to AI in the app. Call `textAI()` or `imageAI()`; a null answer means no
 * key is set and the caller must use its manual fallback. See docs/ai.md.
 */
export function textAI(): TextAI | null {
  switch (pickText()) {
    case "anthropic": return anthropicText();
    case "openai": return openaiText();
    case "gemini": return geminiText();
    default: return null;
  }
}

export function imageAI(): ImageAI | null {
  switch (pickImage()) {
    case "gemini": return geminiImage();
    case "higgsfield": return higgsfieldImage();
    case "openai": return openaiImage();
    default: return null;
  }
}

export { AIError } from "./types";
export type { Aspect, ImageAI, Picture, TextAI } from "./types";
