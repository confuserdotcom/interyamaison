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
export const PREFIX_BYTES = bytes(SYSTEM) + TOOLS.reduce((n, t) => n + (isDeferred(t) ? 0 : bytes(t)), 0);

/** what a deferred tool adds to the prompt once the model has found it */
export const foundBytes = (tool: string) => deferred.get(tool) ?? 0;

/** the most tokens this conversation can weigh, for `holdCall` */
export const weigh = (messages: Anthropic.MessageParam[]) => promptTokens(PREFIX_BYTES, messages, foundBytes);

/** how much the model thinks: the levels the eval compares (CON-336) */
export const EFFORTS = ["low", "medium", "high"] as const;
export type Effort = (typeof EFFORTS)[number];

/** `effort` is only passed by the eval; the site keeps the default until its numbers say otherwise */
export function requestFor(model: string, messages: Anthropic.MessageParam[], effort: Effort = "medium"): Anthropic.MessageStreamParams {
  return {
    model,
    max_tokens: MAX_TOKENS,
    thinking: { type: "adaptive" },
    // said out loud although medium is also the API's default: that default is not ours to rely on
    output_config: { effort },
    // one fixed mark after tools and system, shared by everyone; the other follows the conversation
    system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
    cache_control: { type: "ephemeral" },
    tools: TOOLS,
    messages,
  };
}
