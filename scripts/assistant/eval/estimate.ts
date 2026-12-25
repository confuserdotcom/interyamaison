/**
 * What a call would use, worked out from sizes without asking the API (CON-336). Good enough to say
 * "about a dollar" before paying; the figures of a real run come from the API's own `usage`.
 *
 * What is known: the size of the prompt, the tools and the conversation, and 285 tokens the API adds when there
 * are tools (Opus 5.6 and Sonnet 5.6, https://platform.claude.com/docs/en/about-claude/pricing, read 2026-12-23).
 * What is guessed: 3 bytes a token, and how much the model thinks, for which Anthropic gives no figure.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { type Effort, PREFIX_BYTES, foundBytes } from "@/lib/admin/assistant/request";
import type { Usage } from "@/lib/ai/cost";

const BYTES_A_TOKEN = 3;
const TOOLS_ADD = 285;
/** our guess of the thinking in one call; the first paid run replaces it */
export const THINKING: Record<Effort, number> = { low: 150, medium: 400, high: 1000 };

const tokens = (v: unknown) => Math.ceil(Buffer.byteLength(typeof v === "string" ? v : JSON.stringify(v)) / BYTES_A_TOKEN);
const found = (content: unknown) => [...JSON.stringify(content).matchAll(/"tool_name":"([\w-]+)"/g)].reduce((n, m) => n + Math.ceil(foundBytes(m[1]) / BYTES_A_TOKEN), 0);
/** the prompt and the tools always loaded: the same bytes in every call, so they are read from the cache */
export const PREFIX_TOKENS = Math.ceil(PREFIX_BYTES / BYTES_A_TOKEN) + TOOLS_ADD;

/** the start and the earlier messages are read from the cache; what was added since the last call is written to it */
export function estimate(messages: Anthropic.MessageParam[], answer: Anthropic.ContentBlock[], effort: Effort): Usage {
  let from = messages.length;
  while (from > 0 && messages[from - 1].role !== "assistant") from--;
  // the last answer is new to the cache as well
  const old = messages.slice(0, Math.max(0, from - 1)), fresh = messages.slice(Math.max(0, from - 1));
  const size = (m: Anthropic.MessageParam[]) => (m.length ? tokens(m) + found(m) : 0);
  // a tool search is done inside the call: the model reads the prompt again with the tools it found
  const again = found(answer) ? PREFIX_TOKENS + size(messages) : 0;
  return { input_tokens: found(answer), cache_read_input_tokens: PREFIX_TOKENS + size(old) + again, cache_creation_input_tokens: size(fresh), output_tokens: tokens(answer.filter((b) => b.type !== "tool_search_tool_result")) + THINKING[effort] };
}
