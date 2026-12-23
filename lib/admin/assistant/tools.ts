import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { COMMANDS } from "@/lib/admin/commands/registry";
import { execute } from "@/lib/admin/commands/execute";
import type { AnyCommand, Ctx, Outcome } from "@/lib/admin/commands/types";
import { type Card, type Told, coreTools } from "./core";
import { fit } from "./text";

/**
 * The assistant's tools, made from the commands and never written by hand (CON-334, ADR 0030).
 * The core ones are always loaded. Every other command is declared with `defer_loading`: the model
 * finds it by tool search and only then reads its schema, so 70 schemas do not sit in every call.
 */

/** `catalogue.set_online` is `catalogue_set_online` for the API, which allows no dot; a core tool drops `assistant.` */
export const toolName = (c: Pick<AnyCommand, "name">) => c.name.replace(/^assistant\./, "").replace(".", "_");

/**
 * Not offered: the model writes a reply draft itself. This command would call an AI a second time,
 * outside the day's caps.
 */
const LEFT_OUT = new Set(["requests.draft_reply"]);

const FOUND = COMMANDS.filter((c) => !LEFT_OUT.has(c.name));
const found = new Map(FOUND.map((c) => [toolName(c), c]));
export const CORE = coreTools((n) => found.get(n));
const byName = new Map([...CORE, ...FOUND].map((c) => [toolName(c), c]));
if (byName.size !== CORE.length + FOUND.length) throw new Error("two commands share a tool name");

export const commandOf = (tool: string): AnyCommand | undefined => byName.get(tool);

/** what the model needs to know to choose a core tool; the others say it with their label */
const ABOUT: Record<string, string> = {
  find: "Search clients, requests, quotes, orders, materials and suppliers at once. Start here when you have a name or a number but not the kind of record. For a product use list with kind product.",
  get: "Read one record in full, with its lines and latest events. Prices and amounts come ready to quote.",
  list: "List records of one kind with filters, 20 at a time. The first line gives the exact total, so use it to count too.",
  today: "Everything that waits on the workshop now, ranked: late, today, soon, then the day's visits and deliveries. The same list as the page Aujourd'hui.",
  undo_lookup: "The latest changes on one record: when, who, how, and the old and new values. Use it to say what a field was before.",
  preview: "Work out what a command would do, for example the text of an e-mail or new prices, without doing it.",
  explain_refusal: "Say why this person may not run a command, and who may.",
};

const RUNG = { read: "Reads only.", undo: "Changes data, can be undone.", tap: "Changes data, needs the person's tap." } as const;

function toolOf(c: AnyCommand, core: boolean): Anthropic.Tool {
  const { $schema: _, ...schema } = z.toJSONSchema(c.input, { io: "input" });
  return {
    name: toolName(c),
    // both languages: people ask in French, and tool search matches on words
    description: core ? ABOUT[toolName(c)] : `${c.label.en}. ${c.label.fr}. ${RUNG[c.rung]}`,
    input_schema: schema as Anthropic.Tool.InputSchema,
    ...(core ? {} : { defer_loading: true }),
  };
}

/** in a fixed order: a tool that moves is a new prompt for the cache, and breaks open conversations */
export const TOOLS: Anthropic.ToolUnion[] = [
  { type: "tool_search_tool_bm25_20251119", name: "tool_search_tool_bm25" },
  ...CORE.map((c) => toolOf(c, true)),
  ...[...FOUND].sort((a, b) => (a.name < b.name ? -1 : 1)).map((c) => toolOf(c, false)),
];

/** why a tool did not run, for the screen: what was asked (French, the screen translates), and where the person can do it */
export type Refused = { what: string; why: "reads_only" | "denied" | "login" | "mfa" | "mfa-setup"; href: string | null };
export type ToolAnswer = { text: string; card?: Card; refused?: Refused; error: boolean };
const no = (text: string, refused?: Refused): ToolAnswer => ({ text, error: true, ...(refused ? { refused } : {}) });

/** the page where a person does by hand what the assistant may not, by the first word of the command */
export const PLACE: Record<string, string> = {
  aftersales: "/admin/sav", catalogue: "/admin/produits", clients: "/admin/clients", deliveries: "/admin/deliveries", invoices: "/admin/invoices",
  leads: "/admin/requests", orders: "/admin/orders", prices: "/admin/boutique/prix", production: "/admin/production", promotions: "/admin/boutique/promotions",
  purchases: "/admin/stock/commandes", quotes: "/admin/quotes", reminders: "/admin", requests: "/admin/requests", reviews: "/admin/reviews",
  shop: "/admin/boutique", stock: "/admin/stock", studio: "/admin/produits/studio", visits: "/admin/calendar",
};

/** an outcome in words for the model; the French messages of the commands are kept as they are */
function say(c: AnyCommand, o: Exclude<Outcome<unknown, unknown>, { ok: true }>): ToolAnswer {
  if ("refused" in o) return no(o.refused === "denied" ? "Refused: this person's role may not do this." : o.refused === "login" ? "Refused: the person is signed out." : "Refused: the two-step code is missing.", { what: c.label.fr, why: o.refused, href: null });
  if ("malformed" in o) return no(`Wrong input: ${o.malformed.slice(0, 8).join(", ")}.`);
  const filled = (s: string, vars?: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => String(vars?.[k] ?? m));
  if ("invalid" in o) return no(filled(o.invalid, o.vars));
  if ("conflict" in o) return no(filled(o.conflict, o.vars));
  if ("failed" in o) return no(o.failed);
  return no("This needs the person's confirmation on the screen.");
}

/**
 * Runs what the model asked for, as the person. Only `read` commands run: this is the one check that
 * keeps the assistant from changing anything, whatever the model was told or talked into. Writing
 * comes with the change cards (CON-337).
 */
export async function runTool(name: string, input: unknown, ctx: Ctx): Promise<ToolAnswer> {
  const c = commandOf(name);
  if (!c) return no("There is no such tool.");
  if (c.rung !== "read") return no("Not done. The assistant can only read for now: say what to change and on which screen, the person does it there.", { what: c.label.fr, why: "reads_only", href: PLACE[c.name.split(".")[0]] ?? null });
  try {
    const o = await execute(c, input, ctx);
    if (!o.ok) return say(c, o);
    if (CORE.includes(c)) { const t = o.value as Told; return { text: t.text, card: t.card, error: false }; }
    return { text: fit(JSON.stringify(o.value ?? null), "Ask for less at once."), error: false };
  } catch (e) {
    console.error(`[admin assistant] ${name} failed:`, e instanceof Error ? e.message : e);
    return no("This tool failed. Try once more, then tell the person.");
  }
}
