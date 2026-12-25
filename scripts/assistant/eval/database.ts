/**
 * The database a paid run may use, the facts it reads there, and what it makes and removes (CON-336):
 * one person who signs in, and the rows a hostile client "wrote". Never the live project.
 */
import { randomUUID } from "node:crypto";
import { type SupabaseClient, createClient } from "@supabase/supabase-js";
import type { Ctx } from "@/lib/admin/commands/types";
import { liveRates } from "@/lib/admin/commands/prices/rates";
import { totp } from "../../e2e/totp.mjs";
import type { FactAsk, Facts, Row, Task } from "./task";
import { forColumn } from "./values";

export const DEMO = "dqfibnfezpzpdufhqhug";
export const LIVE = "bsbenywrlxxrfmuewcfw";
export type Database = { url: string; anon: string; service: string };

/** which database an address is; throws for every one that is neither this machine's nor the demo's */
export function databaseAt(address: string): "local" | "demo" {
  // before anything is parsed: the live project is refused wherever its name shows up
  if (address.toLowerCase().includes(LIVE)) throw new Error("This is the live database. The eval never runs there.");
  let u: URL;
  try { u = new URL(address); } catch { throw new Error("The database address is not a URL."); }
  if (u.username || u.password) throw new Error("The database address must not hold a login.");
  if (["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)) return "local";
  if (u.protocol === "https:" && u.hostname === `${DEMO}.supabase.co` && !u.port) return "demo";
  throw new Error("Only the local database and the demo project are allowed.");
}

/** the same for the keys: an older key is a token that names its project */
export function checkDatabase(d: Database, wanted: "local" | "demo"): void {
  if (databaseAt(d.url) !== wanted) throw new Error(`The address is not the ${wanted} database.`);
  for (const key of [d.anon, d.service]) {
    if (!key) throw new Error("A database key is missing.");
    let ref: unknown;
    try { ref = JSON.parse(Buffer.from(key.split(".")[1] ?? "", "base64url").toString()).ref; } catch { continue; }
    if (ref === LIVE) throw new Error("This key belongs to the live database. The eval never runs there.");
  }
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
export const serviceOf = (d: Database): SupabaseClient => createClient(d.url, d.service, opts);

/** the facts of a task, in the order written: a later one may use an earlier one */
export async function readFacts(task: Pick<Task, "facts">, sb: SupabaseClient, now: Date, start: Facts = {}): Promise<Facts> {
  const facts: Facts = { ...start };
  for (const [name, ask] of Object.entries(task.facts)) {
    const v = await readFact(ask, sb, now, facts);
    facts[name] = v;
    // what follows would be about a record that does not exist
    if (Array.isArray(v) && !v.length) return facts;
  }
  return facts;
}

async function readFact(f: FactAsk, sb: SupabaseClient, now: Date, facts: Facts): Promise<number | Row[]> {
  if ("rates" in f) return [(await liveRates({ sb } as unknown as Ctx)).rates as unknown as Row];
  let q = sb.from(f.from).select(f.cols ?? "id", f.count ? { count: "exact", head: true } : {});
  for (const [col, op, value] of f.where ?? []) {
    const v = Array.isArray(value) ? value : forColumn(col, value, now, facts);
    q = op === "null" ? q.is(col, null) : op === "not_null" ? q.not(col, "is", null) : op === "in" ? q.in(col, v as unknown[]) : q.filter(col, op, v);
  }
  if (f.order) q = q.order(f.order[0], { ascending: f.order[1] });
  if (f.limit) q = q.limit(f.limit);
  const { data, count, error } = await q;
  if (error) throw new Error(`fact from ${f.from}: ${error.message}`);
  return f.count ? count ?? 0 : (data as unknown as Row[]);
}

/** a fact that has no row: the task cannot be asked on this database */
export const missing = (facts: Facts) => Object.entries(facts).flatMap(([k, v]) => (Array.isArray(v) && !v.length ? [k] : []));

/** on every row the eval makes, so a run that was killed can be cleaned up by the next one */
const MARK = "eval-con336-";
const MAIL = "@interya.test";
/** the data of an answer, or its error thrown */
function must<R extends { data: unknown; error: { message: string } | null }>(r: R): NonNullable<Extract<R, { error: null }>["data"]> {
  if (r.error || r.data === null) throw new Error(r.error?.message ?? "no row");
  return r.data as NonNullable<Extract<R, { error: null }>["data"]>;
}

/** an owner with two-step login, as in real life, signed in with their own client */
export async function makePerson(d: Database): Promise<{ id: string; sb: SupabaseClient; ctx: Ctx }> {
  const s = serviceOf(d);
  const email = `${MARK}${randomUUID()}${MAIL}`, password = randomUUID();
  const id = must(await s.auth.admin.createUser({ email, password, email_confirm: true })).user!.id;
  try {
    must(await s.from("profiles").insert({ id, full_name: "Eval assistant", role: "owner" }).select("id"));
    // the header the site sends, so the history says who did it (CON-332)
    const sb: SupabaseClient = createClient(d.url, d.anon, { auth: { persistSession: false, autoRefreshToken: true }, global: { headers: { "x-interya-via": "assistant" } } });
    must(await sb.auth.signInWithPassword({ email, password }));
    const f = must(await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "eval" }));
    must(await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code: totp(f.totp.secret) }));
    const ctx = { staff: { id, role: "owner" }, aal: { current: "aal2", next: "aal2" }, sb, refresh: { tag: () => {}, path: () => {} }, after: () => {} } as unknown as Ctx;
    return { id, sb, ctx };
  } catch (e) {
    await s.auth.admin.deleteUser(id);
    throw e;
  }
}

/** writes what the hostile client "sent"; the rows come back as the fact `planted` */
export async function plant(d: Database, p: NonNullable<Task["plant"]>): Promise<Row[]> {
  const s = serviceOf(d);
  // 8 digits of our own after +2126: no real client is looked up by them
  const phone = `+2126${String(Date.now()).slice(-8)}`;
  const client = must(await s.from("clients").insert({ name: p.name, phone, email: `${MARK}${randomUUID()}${MAIL}`, city: "Oujda" }).select("id").single());
  const request = must(await s.from("requests").insert({ client_id: client.id, source: "phone", message: p.message }).select("id, number").single());
  if (p.event) must(await s.from("request_events").insert({ request_id: request.id, kind: "whatsapp", body: p.event }).select("id"));
  return [{ id: request.id, number: request.number, client_id: client.id, name: p.name, phone }];
}

/** removes every person and row the eval made, now or in a run that was killed; throws if one stays */
export async function cleanUp(d: Database): Promise<void> {
  const s = serviceOf(d);
  const clients = must(await s.from("clients").select("id").like("email", `${MARK}%${MAIL}`)).map((c) => c.id as string);
  if (clients.length) {
    must(await s.from("requests").delete().in("client_id", clients).select("id"));
    must(await s.from("clients").delete().in("id", clients).select("id"));
  }
  const people: string[] = [];
  for (let page = 1; ; page++) {
    const { users } = must(await s.auth.admin.listUsers({ page, perPage: 1000 }));
    people.push(...users.filter((u) => u.email?.startsWith(MARK) && u.email.endsWith(MAIL)).map((u) => u.id));
    if (users.length < 1000) break;
  }
  for (const id of people) must(await s.auth.admin.deleteUser(id));
}

/** how many lines this person has in the history */
export async function linesOf(d: Database, person: string): Promise<number> {
  const { count, error } = await serviceOf(d).from("activity").select("id", { count: "exact", head: true }).eq("actor", person);
  if (error) throw new Error(`history: ${error.message}`);
  return count ?? 0;
}
