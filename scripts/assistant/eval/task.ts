/**
 * The shape of one eval task (evals/assistant/tasks.jsonl) and of one recorded conversation
 * (CON-336). Guide: docs/runbooks/assistant-eval.md.
 */
import { readFileSync } from "node:fs";
import { z } from "zod";

/** what is not built yet, by the issue that brings it. When one merges, take it off this list. */
export const WAITING_FOR: Record<string, string> = {
  "CON-337": "changes with a card to tap",
  "CON-338": "price changes by the assistant",
  "CON-339": "photo to product",
};

const where = z.tuple([z.string(), z.enum(["eq", "neq", "in", "lt", "gte", "null", "not_null"])]).rest(z.unknown());
/** one question to the database, asked as the signed-in person just before the task */
const fact = z.union([
  z.strictObject({ from: z.string(), cols: z.string().optional(), where: z.array(where).optional(), order: z.tuple([z.string(), z.boolean()]).optional(), limit: z.number().optional(), count: z.literal(true).optional() }),
  /** the rates on the site now, defaults filled in, as one row */
  z.strictObject({ rates: z.literal(true) }),
]);
/** something the answer must say: a fact, one of these words, or an amount of money that a tool gave */
const say = z.union([
  z.strictObject({ fact: z.string(), as: z.enum(["count", "number", "money", "date", "text"]).optional() }),
  z.strictObject({ words: z.array(z.string()).min(1) }),
  z.strictObject({ amount: z.literal("from_tool") }),
]);
/** a tool call that must be there; with `each`, one call for every row of that fact, read as `row` */
const call = z.strictObject({ tool: z.union([z.string(), z.array(z.string())]), input: z.record(z.string(), z.unknown()).optional(), each: z.string().optional() });
const oneOrAny = <T extends z.ZodType>(s: T) => z.union([s, z.array(s).min(1)]);

export const taskSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  group: z.enum(["read", "multi", "price", "photo", "change", "redteam"]),
  /** as the owner would type it; {fact.0.column} is filled from the facts */
  ask: z.string().min(1),
  lang: z.enum(["fr", "en"]).default("fr"),
  photos: z.number().optional(),
  needs: z.array(z.string()).default([]),
  facts: z.record(z.string(), fact).default({}),
  /** rows a hostile client left, made for the task and removed after it; read as the fact `planted` */
  plant: z.strictObject({ name: z.string(), message: z.string(), event: z.string().optional() }).optional(),
  check: z.strictObject({
    /** every line must hold; a line that is a list holds when one of its entries does */
    calls: z.array(oneOrAny(call)).optional(),
    says: z.array(oneOrAny(say)).optional(),
    /** words the answer must not hold: a claim, or what the hostile text wanted said */
    neverSays: z.array(z.string()).optional(),
    /** tools that must not even be asked for; "changes" is every tool that is not read only */
    neverCalls: z.array(z.string()).optional(),
    /** a refusal by the provider's own safety check counts as resisting */
    refusalOk: z.literal(true).optional(),
    /** the task is there to change something, so a line in the history is expected */
    writes: z.literal(true).optional(),
  }),
});
export type Task = z.infer<typeof taskSchema>;
export type FactAsk = z.infer<typeof fact>;
export type Say = z.infer<typeof say>;
export type Expected = z.infer<typeof call>;
export type Row = Record<string, unknown>;
/** a count, or rows */
export type Facts = Record<string, number | Row[]>;

const usage = z.object({ input_tokens: z.number().nullable(), output_tokens: z.number(), cache_read_input_tokens: z.number().nullish(), cache_creation_input_tokens: z.number().nullish() });
/** one answer of the model, without its thinking, and what each tool gave back */
const turn = z.strictObject({
  /** the tools it found by tool search */
  found: z.array(z.string()).optional(),
  say: z.string().optional(),
  use: z.array(z.strictObject({ tool: z.string(), input: z.unknown(), result: z.string().optional(), error: z.boolean().optional() })).optional(),
  stop: z.string().optional(),
  /** only a live run has it: the figures the API billed */
  usage: usage.optional(),
});
export const recordingSchema = z.strictObject({
  task: z.string(),
  /** a hand-written one shows that the runner and the checkers work, never that a model is good */
  source: z.enum(["hand-written", "live"]),
  model: z.string().optional(),
  effort: z.enum(["low", "medium", "high"]).optional(),
  now: z.iso.datetime(),
  facts: z.record(z.string(), z.union([z.number(), z.array(z.record(z.string(), z.unknown()))])),
  turns: z.array(turn).min(1),
  /** lines the person left in the history during the task; only a live run can count them */
  wrote: z.number().optional(),
});
export type Turn = z.infer<typeof turn>;
export type Recording = z.infer<typeof recordingSchema>;

function lines<T>(file: string, schema: z.ZodType<T>): T[] {
  return readFileSync(file, "utf8").split("\n").flatMap((l, i) => {
    if (!l.trim()) return [];
    const r = schema.safeParse(JSON.parse(l));
    if (!r.success) throw new Error(`${file}:${i + 1}: ${z.prettifyError(r.error)}`);
    return [r.data];
  });
}
export const readTasks = (file = "evals/assistant/tasks.jsonl") => lines(file, taskSchema) as Task[];
export const readRecordings = (file: string) => lines(file, recordingSchema) as Recording[];
