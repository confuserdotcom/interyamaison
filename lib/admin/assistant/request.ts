import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { MAX_TOKENS, promptTokens } from "./loop";
import { SYSTEM } from "./prompt";
import { TOOLS } from "./tools";

/**
 * The request to the model, in one place, so the route, the cache probe and the prefix test all
 * mean the same bytes (CON-334).
 */

const bytes = (v: unknown) => Buffer.byteLength(JSON.stringify(v));
const isDeferred = (t: Anthropic.ToolUnion) => "defer_loading" in t && t.defer_loading === true;
const deferred = new Map(TOOLS.flatMap((t) => (isDeferred(t) && "name" in t ? [[t.name, bytes(t)] as const] : [])));
/** what every call starts with; a deferred tool is not part of it until it is found */
const PREFIX = bytes(SYSTEM) + TOOLS.reduce((n, t) => n + (isDeferred(t) ? 0 : bytes(t)), 0);

/** the most tokens this conversation can weigh, for `holdCall` */
export const weigh = (messages: Anthropic.MessageParam[]) => promptTokens(PREFIX, messages, (t) => deferred.get(t) ?? 0);

export function requestFor(model: string, messages: Anthropic.MessageParam[]): Anthropic.MessageStreamParams {
  return {
    model,
    max_tokens: MAX_TOKENS,
    thinking: { type: "adaptive" },
    // said out loud although it is the default: the eval sets it (CON-336)
    output_config: { effort: "medium" },
    // one fixed mark after tools and system, shared by everyone; the other follows the conversation
    system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
    cache_control: { type: "ephemeral" },
    tools: TOOLS,
    messages,
  };
}
