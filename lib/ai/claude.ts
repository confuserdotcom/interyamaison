import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/** One model for the advisor, the photo reader and the photo studio prompts. */
export const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

let client: Anthropic | null = null;

/** null when this deployment has no key: every AI feature then falls back to WhatsApp or the team */
export function claude(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  client ??= new Anthropic({ maxRetries: 1, timeout: 60_000 });
  return client;
}

/** a small fixed-window limit per visitor, so a script cannot run up the bill */
const hits = new Map<string, { n: number; at: number }>();
export function allow(key: string, max: number, windowMs = 60 * 60_000) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || now - h.at > windowMs) {
    hits.set(key, { n: 1, at: now });
    if (hits.size > 5000) for (const [k, v] of hits) if (now - v.at > windowMs) hits.delete(k);
    return true;
  }
  h.n++;
  return h.n <= max;
}

export const clientIp = (h: Headers) => (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "anon";
