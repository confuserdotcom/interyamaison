import type Anthropic from "@anthropic-ai/sdk";
import type { Usage } from "@/lib/ai/cost";
import { MAX_TOKENS } from "./loop";

/**
 * What a call that never finished can have cost, so it does not hold its full estimate until the next
 * day (CON-432). `null` means "unknown": the hold stays. The caps must never undercount, so only what
 * Anthropic documents is settled lower, checked on 2026-12-23:
 *
 * - "You're billed only for successful API calls and completed tasks. Failed requests aren't charged."
 *   and "If your client disconnects or times out in the middle of a request that was on track to
 *   succeed, that request is still charged."
 *   https://support.claude.com/en/articles/8977456-how-do-i-pay-for-my-claude-api-usage
 * - `message_start` carries the input and cache counts, `output_tokens` only the first few; the real
 *   output, thinking included, comes in the last `message_delta`, which a stopped stream never sends.
 *   https://platform.claude.com/docs/en/build-with-claude/streaming
 *   https://platform.claude.com/docs/en/build-with-claude/thinking/pricing
 */

/**
 * Turned away before the model ran: the request, the key, the account, a rate limit, or an overload.
 * Not 500 and 504: the API gives those while it is already working on an answer.
 */
const TURNED_AWAY = new Set<number | null>([400, 401, 402, 403, 404, 413, 429, 529]);

/** what a stream can hold when nothing but the model ran: a server tool adds input after `message_start` */
const MODEL_ONLY = new Set(["thinking", "redacted_thinking", "text", "tool_use"]);

/**
 * The output of a stopped stream is a guess, high on purpose. Thinking is billed and never shown
 * (the API sends it empty), so the words received say little: time says more. We count from the moment
 * the request left, waiting included, at 200 tokens a second. Anthropic publishes no speed; this is
 * our own figure, meant to be above what the model writes. On top come the words received, at two
 * bytes a token as in `promptTokens`, although the time already covers them, and 1,000 tokens for what
 * was written but had not arrived. Never more than `max_tokens`, the API's own limit and what was held.
 */
const TOKENS_A_SECOND = 200;
const ON_THE_WAY = 1000;

export type CutCall = {
  /** the HTTP status of every try, the SDK's own retries included; null for one that got no answer */
  tries: (number | null)[];
  /** the answer as far as it came, from `message_start` on */
  message?: Pick<Anthropic.Message, "content"> & { usage?: Anthropic.Usage | null };
  latencyMs: number;
};

export function usageOfCut({ tries, message, latencyMs }: CutCall): Usage | null {
  // a try that got no answer, or a 500, may be charged as well, and nothing says how much
  const turnedAway = (list: (number | null)[]) => list.every((s) => TURNED_AWAY.has(s));
  if (!message) return tries.length && turnedAway(tries) ? { input_tokens: 0, output_tokens: 0 } : null;
  if (!turnedAway(tries.slice(0, -1))) return null;

  const u = message.usage;
  if (typeof u?.input_tokens !== "number" || !message.content.every((b) => MODEL_ONLY.has(b.type))) return null;
  const received = message.content.reduce((n, b) => n + Buffer.byteLength(b.type === "text" ? b.text : b.type === "tool_use" ? JSON.stringify(b.input) ?? "" : ""), 0);
  const guess = ON_THE_WAY + Math.ceil(received / 2) + Math.ceil((latencyMs / 1000) * TOKENS_A_SECOND);
  return { ...u, output_tokens: Math.min(MAX_TOKENS, Math.max(guess, u.output_tokens ?? 0)) };
}
