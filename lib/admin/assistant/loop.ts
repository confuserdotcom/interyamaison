import type Anthropic from "@anthropic-ai/sdk";
import { fr } from "@/lib/admin/i18n/core";
import { advisorOffFor } from "@/lib/ai/offline";
import { schemaFailed } from "@/lib/ai/stop";
import type { Usage } from "@/lib/ai/cost";
import type { Card } from "./core";
import type { Refused, ToolAnswer } from "./tools";

/**
 * One turn of the assistant: the person's message, then calls to the model and tools until it has
 * answered (CON-334, ADR 0030). Everything outside is handed in, so loop.test.ts runs it with
 * recorded answers and no call is ever paid for in a test.
 *
 * Three rules it keeps:
 * - every call is held against the day's caps before it is made;
 * - the conversation is only added to, and is saved only where it can go on from: after an answer, or
 *   after a tool call together with its result. A turn that dies leaves nothing half-written;
 * - an answer that was cut short or refused is dropped, and none of its tools run.
 */

/** the most calls to the model for one message; a real task needs two to four */
export const MAX_CALLS = 8;
/** thinking included. Answers are short, and this is also what each call holds against the caps */
export const MAX_TOKENS = 8000;

export type Stop =
  | "refused" | "too_long" | "conversation_full" | "too_many_steps" | "busy" | "off" | "failed" | "not_saved" | "changed"
  | "cap_person" | "cap_company" | "unavailable";

/** the reasons worded here; the caps bring their own words from `holdCall` */
type OwnStop = Exclude<Stop, "cap_person" | "cap_company" | "unavailable">;

/** what to tell the person, in French; the route translates it */
export const STOPPED: Record<OwnStop, string> = {
  refused: fr("L'assistant ne peut pas répondre à cette demande. Reformulez-la, ou faites-le directement dans l'admin."),
  too_long: fr("La réponse était trop longue et a été coupée. Demandez moins à la fois."),
  conversation_full: fr("Cette conversation est trop longue. Commencez-en une nouvelle."),
  too_many_steps: fr("La demande prend trop d'étapes. Découpez-la en demandes plus simples."),
  busy: fr("L'assistant est très demandé en ce moment. Réessayez dans une minute."),
  off: fr("L'assistant n'est pas activé pour le moment. Le reste de l'admin fonctionne."),
  failed: fr("L'assistant n'a pas pu répondre. Réessayez."),
  not_saved: fr("La conversation n'a pas pu être enregistrée. Réessayez."),
  changed: fr("Cette conversation a continué dans un autre onglet. Rechargez-la."),
};

export type LoopEvent =
  | { type: "text"; text: string }
  /** `input` lets the screen read the same rows again, or the next ones, without a call to the model */
  | { type: "tool"; id: string; name: string; input: unknown }
  | { type: "result"; id: string; name: string; error: boolean; card?: Card; refused?: Refused }
  /** the words shown since the last tool were dropped: take them off the screen */
  | { type: "drop" }
  | { type: "stop"; reason: Stop; message: string }
  | { type: "done"; last: number };

type Answer = Pick<Anthropic.Message, "content" | "usage"> & { stop_reason: string | null };
type Saved = { last: number } | { error: "refused" | "not_found" | "closed" | "out_of_order" | "failed" };
type Held = { ok: true; id: string } | { ok: false; refused: "person" | "company" | "unavailable"; message: string };

export type LoopDeps = {
  /** one call to the model with the whole conversation; `onText` gets the words as they come */
  call: (messages: Anthropic.MessageParam[], onText: (s: string) => void) => Promise<Answer>;
  /** what the call that just threw can have used at most; null when nobody can say (cut.ts) */
  spent: () => Usage | null;
  hold: (messages: Anthropic.MessageParam[]) => Promise<Held>;
  settle: (id: string, c: { usage: Usage; tools: string[]; latencyMs: number; stopReason: string | null }) => Promise<void>;
  save: (after: number, messages: Anthropic.MessageParam[]) => Promise<Saved>;
  tool: (name: string, input: unknown) => Promise<ToolAnswer>;
  emit: (e: LoopEvent) => void;
  /** the person pressed stop or left */
  signal?: AbortSignal;
};

/** a provider error as the reason to give; 429 and 529 pass, a dead key or an empty account does not */
export function stopFor(e: unknown): OwnStop {
  const status = (e as { status?: number } | null)?.status;
  const message = e instanceof Error ? e.message : "";
  if (advisorOffFor(status, message)) return "off";
  if (status === 429 || status === 529) return "busy";
  if (status === 413 || (status === 400 && /prompt is too long/i.test(message))) return "conversation_full";
  return "failed";
}

export async function runTurn(history: Anthropic.MessageParam[], last: number, turn: Anthropic.MessageParam[], d: LoopDeps): Promise<void> {
  const messages = [...history];
  /** said but not saved yet */
  let fresh: Anthropic.MessageParam[] = [];
  const add = (...m: Anthropic.MessageParam[]) => { messages.push(...m); fresh.push(...m); };
  const stop = (reason: OwnStop) => d.emit({ type: "stop", reason, message: STOPPED[reason] });
  const save = async (): Promise<boolean> => {
    const r = await d.save(last, fresh);
    if ("error" in r) { stop(r.error === "out_of_order" || r.error === "closed" ? "changed" : "not_saved"); return false; }
    last = r.last;
    fresh = [];
    return true;
  };

  add(...turn);
  let retried = false;
  for (let n = 0; n < MAX_CALLS; n++) {
    if (d.signal?.aborted) return;
    const held = await d.hold(messages);
    if (!held.ok) {
      d.emit({ type: "stop", reason: held.refused === "unavailable" ? "unavailable" : `cap_${held.refused}`, message: held.message });
      return;
    }
    const start = Date.now();
    let said = false;
    let r: Answer;
    try {
      r = await d.call(messages, (text) => { said = true; d.emit({ type: "text", text }); });
    } catch (e) {
      // when what it used is unknown its estimate stays held: the caps never undercount
      const usage = d.spent();
      if (usage) await d.settle(held.id, { usage, tools: [], latencyMs: Date.now() - start, stopReason: usage.output_tokens ? "cut" : "turned_away" });
      if (d.signal?.aborted) return;
      console.error("[admin assistant] call failed:", (e as { status?: number })?.status ?? "", e instanceof Error ? e.message : e);
      if (said) d.emit({ type: "drop" });
      stop(stopFor(e));
      return;
    }
    const uses = r.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    await d.settle(held.id, { usage: r.usage, tools: uses.map((u) => u.name), latencyMs: Date.now() - start, stopReason: r.stop_reason });

    if (r.stop_reason === "end_turn" || r.stop_reason === "stop_sequence") {
      // an answer with no words cannot be stored or shown
      if (!r.content.length) return stop("failed");
      add({ role: "assistant", content: r.content });
      if (await save()) d.emit({ type: "done", last });
      return;
    }
    if (r.stop_reason === "pause_turn") {
      // tool search stopped halfway on their side: sent back as it is, it goes on
      add({ role: "assistant", content: r.content });
      continue;
    }
    if (r.stop_reason === "tool_use" && uses.length) {
      for (const u of uses) d.emit({ type: "tool", id: u.id, name: u.name, input: u.input });
      const results = await Promise.all(uses.map(async (u): Promise<Anthropic.ToolResultBlockParam> => {
        const a = await d.tool(u.name, u.input);
        d.emit({ type: "result", id: u.id, name: u.name, error: a.error, ...(a.card ? { card: a.card } : {}), ...(a.refused ? { refused: a.refused } : {}) });
        return { type: "tool_result", tool_use_id: u.id, content: a.text, ...(a.error ? { is_error: true } : {}) };
      }));
      add({ role: "assistant", content: r.content }, { role: "user", content: results });
      if (!(await save())) return;
      continue;
    }

    // everything below is an answer we do not keep
    if (said) d.emit({ type: "drop" });
    if (schemaFailed(r.stop_reason) && !retried) { retried = true; continue; }
    return stop(r.stop_reason === "refusal" ? "refused" : r.stop_reason === "max_tokens" ? "too_long" : r.stop_reason === "model_context_window_exceeded" ? "conversation_full" : "failed");
  }
  stop("too_many_steps");
}

/**
 * A high guess of a prompt's tokens, to hold against the caps: two bytes a token, where real text is
 * nearer three or four. The API's own counter refuses requests with tool search, so it cannot be
 * asked. `found` gives the size of a tool once the model has found it: its schema then joins the prompt.
 */
export function promptTokens(prefixBytes: number, messages: Anthropic.MessageParam[], found: (tool: string) => number): number {
  const text = JSON.stringify(messages);
  let bytes = prefixBytes + Buffer.byteLength(text);
  for (const m of text.matchAll(/"type":"tool_reference","tool_name":"([\w-]+)"|"tool_name":"([\w-]+)","type":"tool_reference"/g)) bytes += found(m[1] ?? m[2]);
  return Math.ceil(bytes / 2);
}
