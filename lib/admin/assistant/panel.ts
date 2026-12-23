import type { LoopEvent, Stop } from "./loop";
import type { Card } from "./core";
import type { Refused } from "./tools";

/**
 * What the assistant's panel shows, worked out from the stream (CON-335). Pure, so panel.test.ts
 * covers every way an answer can go without a browser. The server half is the route and loop.ts.
 */

export type StreamEvent = LoopEvent | { type: "conversation"; id: string };

/** a refusal before the stream (the route's `error`), or the connection itself */
export type PanelStop = Stop | "network" | "photo" | "login" | "mfa" | "mfa-setup" | "denied" | "closed" | "not_found" | "bad";

export type Part =
  | { type: "text"; text: string }
  | { type: "tool"; id: string; name: string; input?: unknown; state: "running" | "done" | "failed"; card?: Card; refused?: Refused };

export type Photo = { id: string; url: string };
export type Turn = {
  key: string;
  /** what the person wrote; null for a chip, which asks no model */
  text: string | null;
  /** the chip's own words, so its rows say which list they are */
  label?: string;
  photos: Photo[];
  parts: Part[];
  /** `stopped`: the person pressed stop */
  state: "waiting" | "done" | "stopped" | "failed";
  stop?: { reason: PanelStop; message: string };
};

/** whole events out of what has arrived, and what is left of the one still coming */
export function takeEvents(buffer: string): { events: StreamEvent[]; rest: string } {
  const blocks = buffer.split("\n\n");
  const rest = blocks.pop() ?? "";
  const events = blocks.flatMap((b) => {
    if (!b.startsWith("data: ")) return [];
    try { return [JSON.parse(b.slice(6)) as StreamEvent]; } catch { return []; }
  });
  return { events, rest };
}

/** the turn after one event of the stream */
export function applyEvent(turn: Turn, e: StreamEvent): Turn {
  const last = turn.parts.at(-1);
  switch (e.type) {
    case "text":
      return { ...turn, parts: last?.type === "text" ? [...turn.parts.slice(0, -1), { type: "text", text: last.text + e.text }] : [...turn.parts, { type: "text", text: e.text }] };
    // the words since the last tool belong to an answer that was dropped
    case "drop":
      return last?.type === "text" ? { ...turn, parts: turn.parts.slice(0, -1) } : turn;
    case "tool":
      return { ...turn, parts: [...turn.parts, { type: "tool", id: e.id, name: e.name, input: e.input, state: "running" }] };
    case "result":
      return { ...turn, parts: turn.parts.map((p) => (p.type === "tool" && p.id === e.id ? { ...p, state: e.error ? "failed" : "done", card: e.card, refused: e.refused } : p)) };
    case "stop":
      return { ...ended(turn), state: "failed", stop: { reason: e.reason, message: e.message } };
    case "done":
      return { ...ended(turn), state: "done" };
    default:
      return turn;
  }
}

/** nothing goes on turning once an answer is over */
export const ended = (turn: Turn): Turn => ({ ...turn, parts: turn.parts.map((p) => (p.type === "tool" && p.state === "running" ? { ...p, state: "failed" } : p)) });

/** what the person can do next: one button, or none when trying again would say the same */
export type Next = "retry" | "new" | "reload" | "login" | "code" | "setup" | null;
export function nextStep(reason: PanelStop): Next {
  switch (reason) {
    case "busy": case "failed": case "not_saved": case "unavailable": case "network": case "photo": return "retry";
    case "conversation_full": case "closed": case "not_found": return "new";
    case "changed": return "reload";
    case "login": return "login";
    case "mfa": return "code";
    case "mfa-setup": return "setup";
    default: return null;
  }
}

type Stored = { role: string; content: unknown; created_at: string };
type Block = { type: string; text?: string; id?: string; name?: string; input?: unknown; tool_use_id?: string; is_error?: boolean };

/**
 * A past conversation as turns. The rows a tool gave were never stored as data, so a reading comes
 * back without its card and the panel offers to read it again, which costs no model call.
 */
export function replay(messages: Stored[], photos: (Photo & { created_at: string })[]): Turn[] {
  const turns: Turn[] = [];
  let left = [...photos];
  messages.forEach((m, i) => {
    const blocks = (Array.isArray(m.content) ? m.content : []) as Block[];
    const turn = turns.at(-1);
    if (m.role === "user" && !blocks.some((b) => b.type === "tool_result")) {
      // a photo is stored just before the message it came with
      const mine = left.filter((p) => p.created_at <= m.created_at);
      left = left.filter((p) => !mine.includes(p));
      turns.push({ key: `past-${i}`, text: blocks.map((b) => b.text ?? "").join("\n"), photos: mine.map(({ id, url }) => ({ id, url })), parts: [], state: "done" });
    } else if (m.role === "user" && turn) {
      for (const b of blocks) if (b.is_error) turn.parts = turn.parts.map((p) => (p.type === "tool" && p.id === b.tool_use_id ? { ...p, state: "failed" } : p));
    } else if (m.role === "assistant" && turn) {
      for (const b of blocks) {
        if (b.type === "text" && b.text?.trim()) turn.parts = [...turn.parts, { type: "text", text: b.text }];
        if (b.type === "tool_use") turn.parts = [...turn.parts, { type: "tool", id: b.id!, name: b.name!, input: b.input, state: "done" }];
      }
    }
  });
  return turns;
}

/** plain words with **bold** and the admin's own addresses; anything else stays the text it is */
export type Bit = { type: "text" | "bold" | "link"; text: string };
export function bits(text: string): Bit[] {
  const out: Bit[] = [];
  let at = 0;
  for (const m of text.matchAll(/\*\*([^*\n]+)\*\*|(?<![\w/.:-])\/admin(?:\/[\w-]+)*/g)) {
    if (m.index > at) out.push({ type: "text", text: text.slice(at, m.index) });
    out.push(m[1] ? { type: "bold", text: m[1] } : { type: "link", text: m[0] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ type: "text", text: text.slice(at) });
  return out;
}
