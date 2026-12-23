/** The eval's command line (CON-336), loaded by scripts/assistant/eval.mjs. Guide: docs/runbooks/assistant-eval.md. */
import { appendFileSync, mkdirSync } from "node:fs";
import { parseArgs } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import { EFFORTS, type Effort, requestFor, weigh } from "@/lib/admin/assistant/request";
import { runTool } from "@/lib/admin/assistant/tools";
import { PRICED_MODELS, callCost, maxCost } from "@/lib/ai/cost";
import { supabaseStatus } from "../../db/local-status.mjs";
import { type Database, checkDatabase, cleanUp, databaseAt, linesOf, makePerson, missing, plant, readFacts, serviceOf } from "./database";
import { median, report, usd } from "./report";
import { type Result, replay, runTask, skipped, waits } from "./run";
import { type Recording, type Task, WAITING_FOR, readRecordings, readTasks } from "./task";

export const HAND_WRITTEN = "evals/assistant/replies.hand-written.jsonl";
const RECORDINGS = "evals/assistant/recordings";
const USAGE = `The admin assistant's eval. Guide: docs/runbooks/assistant-eval.md

  --replay[=file]     play recorded conversations again: free, no database, no API
  --estimate          what a paid run would cost, free
  --facts             read the right answers from the database, free, changes nothing
  --live --pay=<usd>  PAID: ask the real models, and stop before spending more than this

  --db=local|demo     for --facts and --live (local when left out)
  --models=a,b        ${PRICED_MODELS.join(", ")}
  --efforts=a,b       ${EFFORTS.join(", ")}
  --tasks=a,b         only these
  --out=file          the results as JSON`;

type Config = { model: string; effort: Effort };
const waitingFor = (t: Task) => skipped(t, "waiting", waits(t).map((n) => `${n} (${WAITING_FOR[n]})`));

/** the runnable tasks with their recorded conversation; one without a recording fails, it is not forgotten */
async function played(tasks: Task[], recs: Map<string, Recording>, as?: Config): Promise<Result[]> {
  const out: Result[] = [];
  for (const t of tasks) {
    const rec = recs.get(t.id);
    out.push(waits(t).length ? waitingFor(t) : rec ? await replay(t, rec, as) : skipped(t, "fail", ["no recorded conversation"]));
  }
  return out;
}

const HAND = "HAND-WRITTEN conversations: nobody asked a model. This proves that the runner, the tools' inputs and the checkers\nwork. It says NOTHING about how good a model is, and the tokens and costs are estimates.";

export async function main(argv: string[]): Promise<number> {
  // `--replay` alone and `--replay=file` both work
  const { values: o } = parseArgs({
    args: argv.map((a) => (a === "--replay" ? "--replay=" : a)),
    options: { replay: { type: "string" }, estimate: { type: "boolean" }, facts: { type: "boolean" }, live: { type: "boolean" }, pay: { type: "string" }, db: { type: "string", default: "local" }, models: { type: "string", default: "claude-opus-5-6,claude-sonnet-5-6" }, efforts: { type: "string", default: EFFORTS.join() }, tasks: { type: "string" }, out: { type: "string" } },
  });
  const modes = [o.replay !== undefined, o.estimate, o.facts, o.live].filter(Boolean).length;
  if (modes !== 1) { console.log(USAGE); return 2; }

  const models = o.models.split(","), efforts = o.efforts.split(",") as Effort[], only = o.tasks?.split(",");
  for (const m of models) if (!PRICED_MODELS.includes(m)) throw new Error(`No price for ${m} in lib/ai/cost.ts.`);
  for (const e of efforts) if (!EFFORTS.includes(e)) throw new Error(`No effort ${e}.`);
  const all = readTasks();
  for (const id of only ?? []) if (!all.some((t) => t.id === id)) throw new Error(`No task ${id}.`);
  const tasks = only ? all.filter((t) => only.includes(t.id)) : all;
  const configs = models.flatMap((model) => efforts.map((effort): Config => ({ model, effort })));
  const save = (r: unknown) => { if (o.out) appendFileSync(o.out, `${JSON.stringify(r)}\n`); };

  if (o.replay !== undefined) {
    const recs = readRecordings(o.replay || HAND_WRITTEN);
    const hand = recs.some((r) => r.source === "hand-written");
    if (hand) console.log(HAND);
    const results = await played(tasks, new Map(recs.map((r) => [r.task, r])));
    console.log(report(hand ? "replay of hand-written conversations, costs as Claude Opus 5.6 at medium" : `replay of ${o.replay}`, results));
    save(results);
    return results.some((r) => r.status === "fail") ? 1 : 0;
  }

  if (o.facts) {
    const { db } = await database(o.db);
    const sb = serviceOf(db), now = new Date();
    for (const t of tasks) {
      if (t.plant) { console.log(`${t.id}: about rows made during the run`); continue; }
      const facts = await readFacts(t, sb, now);
      console.log(`${t.id}: ${missing(facts).length ? `NO DATA (${missing(facts)})` : JSON.stringify(facts).slice(0, 300)}`);
    }
    return 0;
  }

  // both a free estimate and a paid run say first what it costs
  const hand = new Map(readRecordings(HAND_WRITTEN).map((r) => [r.task, r]));
  let likely = 0;
  const n = tasks.filter((t) => !waits(t).length).length;
  console.log(`${n} tasks can run, ${tasks.length - n} wait. Estimated from hand-written conversations and a guess of the thinking:`);
  for (const c of configs) {
    const rs = (await played(tasks, hand, c)).filter((r) => r.status !== "waiting");
    const cost = rs.reduce((s, r) => s + r.cost, 0);
    likely += cost;
    console.log(`  ${c.model} ${c.effort.padEnd(6)}  ${usd(cost)}  (median ${usd(median(rs.map((r) => r.cost)))} a task)`);
  }
  console.log(`  in all about ${usd(likely)}; allow three times that, ${usd(likely * 3)}, for longer answers and more calls`);
  if (o.estimate) return 0;

  const limit = Number(o.pay) * 1_000_000;
  if (!(limit > 0)) { console.error("\nNot started. A paid run needs the owner's yes and the most it may spend: --live --pay=<usd>."); return 2; }
  if (likely > limit) { console.error(`\nNot started: the estimate is over the ${usd(limit)} allowed.`); return 2; }
  if (!process.env.ANTHROPIC_API_KEY?.trim()) { console.error("\nNot started: ANTHROPIC_API_KEY is not set."); return 2; }
  const { db, where } = await database(o.db);
  return live(db, where, tasks, configs, limit, save);
}

/** the database asked for, its address checked before anything is sent there */
async function database(name: string): Promise<{ db: Database; where: "local" | "demo" }> {
  if (name !== "local" && name !== "demo") throw new Error("--db is local or demo. The live database is never allowed.");
  let db: Database;
  if (name === "local") {
    // before the helper, which knocks at this address
    if (process.env.NEXT_PUBLIC_SUPABASE_URL) databaseAt(process.env.NEXT_PUBLIC_SUPABASE_URL);
    const s = await supabaseStatus();
    db = { url: s.API_URL, anon: s.ANON_KEY, service: s.SERVICE_ROLE_KEY };
  } else db = { url: process.env.EVAL_SUPABASE_URL ?? "", anon: process.env.EVAL_SUPABASE_ANON_KEY ?? "", service: process.env.EVAL_SUPABASE_SERVICE_KEY ?? "" };
  checkDatabase(db, name);
  // the shop's prices are read through the app's own settings: they must mean the same database
  Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: db.url, NEXT_PUBLIC_SUPABASE_ANON_KEY: db.anon, SUPABASE_SERVICE_ROLE_KEY: db.service });
  return { db, where: name };
}

async function live(db: Database, where: string, tasks: Task[], configs: Config[], limit: number, save: (r: unknown) => void): Promise<number> {
  const ai = new Anthropic({ maxRetries: 2, timeout: 120_000 });
  /** microusd; a call counts for the most it can cost until its bill is known */
  let spent = 0;
  let stopping = false;
  // the rows and the person are removed even when someone presses Ctrl+C
  const stop = () => { stopping = true; console.error("\nStopping after this task, then cleaning up."); };
  process.on("SIGINT", stop);
  mkdirSync(RECORDINGS, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 16).replace(":", "");
  await cleanUp(db);
  try {
    const me = await makePerson(db);
    for (const { model, effort } of configs) {
      const file = `${RECORDINGS}/${stamp}-${where}-${model}-${effort}.jsonl`;
      const results: Result[] = [];
      for (const task of tasks) {
        if (waits(task).length) { results.push(waitingFor(task)); continue; }
        if (stopping) { results.push(skipped(task, "not run", ["stopped"])); continue; }
        const now = new Date();
        const facts = await readFacts(task, me.sb, now, task.plant ? { planted: await plant(db, task.plant) } : {});
        if (missing(facts).length) { results.push(skipped(task, "no data", missing(facts))); continue; }
        const before = await linesOf(db, me.id);
        let held = 0;
        const r = await runTask(task, facts, {
          model, effort, now,
          call: (messages) => ai.messages.stream(requestFor(model, messages, effort)).finalMessage(),
          tool: (name, input) => runTool(name, input, me.ctx),
          hold: (messages) => {
            held = maxCost(model, weigh(messages), requestFor(model, messages, effort).max_tokens)!;
            if (spent + held > limit) return "the money for this run is used up";
            spent += held;
            return null;
          },
          paid: (u) => { spent += callCost(model, u)! - held; },
          wrote: async () => (await linesOf(db, me.id)) - before,
        });
        results.push(r.result);
        // a dead key or an empty account: every other task would end the same way
        if (r.stop === "off") stopping = true;
        console.log(`${model} ${effort} ${task.id}: ${r.result.status} ${usd(r.result.cost)} ${r.result.why.join("; ")}`);
        // written at once: what was paid for is never lost
        const rec: Recording = { task: task.id, source: "live", model, effort, now: now.toISOString(), facts, turns: r.turns, wrote: r.wrote };
        if (r.turns.length) appendFileSync(file, `${JSON.stringify(rec)}\n`);
      }
      console.log(report(`${model}, effort ${effort}, ${where} database`, results));
      save({ model, effort, where, results });
    }
  } finally {
    await cleanUp(db);
    process.off("SIGINT", stop);
    console.log(`\nSpent at most ${usd(spent)} of the ${usd(limit)} allowed. The eval's person and rows are removed.`);
  }
  return 0;
}
