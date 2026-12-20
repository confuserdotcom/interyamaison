import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/** The site advisor (app/api/assistant) runs a Claude tool loop, so it stays on Anthropic. Everything else goes through lib/ai/index.ts. */
export const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

let client: Anthropic | null = null;

/** whether this deployment can run the advisor: without a key its button is not shown at all (CON-326) */
export const advisorOn = (env: Record<string, string | undefined> = process.env) => !!env.ANTHROPIC_API_KEY?.trim();

/** null when this deployment has no key: every AI feature then falls back to WhatsApp or the team */
export function claude(): Anthropic | null {
  if (!advisorOn()) return null;
  client ??= new Anthropic({ maxRetries: 1, timeout: 60_000 });
  return client;
}

export { allow, clientIp } from "./limit";
