// Waking the timed work from the database (CON-433, ADR 0038): who can read, make and claim a
// ticket, each ticket works once and for two minutes, and two runs at once send nothing twice.
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { fakeSender } from "../../lib/integrations/email";
import { type AutomationDb, runAutomations } from "../../lib/automations/run";
import { anon, makeUser, service, signedIn } from "./clients";

const s = service();
let people: [string, SupabaseClient][];
let manager: SupabaseClient;
const made: string[] = [], runs: number[] = [];

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
/** as `postgres`, the role the schedule runs as; no API key can do this */
const sql = (q: string) =>
  execFileSync("docker", ["exec", "-i", "supabase_db_site", "psql", "-U", "postgres", "-qAt", "-v", "ON_ERROR_STOP=1"], { input: q, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const hash = (t: string) => `sha256(convert_to('${t}', 'UTF8'))`;
/** a ticket as cron_wake leaves it, without the call */
function ticket(age = "0 seconds") {
  const t = randomBytes(32).toString("hex");
  sql(`insert into public.cron_tickets (hash, made_at) values (${hash(t)}, now() - interval '${age}')`);
  made.push(t);
  return t;
}
const claim = async (t: string) => (await s.rpc("cron_claim", { p_ticket: t })).data;

beforeAll(async () => {
  const [owner, mgr, staff] = await Promise.all([makeUser("owner"), makeUser("manager"), makeUser("staff")]);
  manager = await signedIn(mgr);
  people = [["a visitor", anon()], ["the owner", await signedIn(owner)], ["the manager", manager], ["staff", await signedIn(staff)]];
}, 60000);
afterAll(() => {
  if (made.length) sql(`delete from public.cron_tickets where hash in (${made.map(hash).join(", ")})`);
  if (runs.length) sql(`delete from public.cron_runs where id in (${runs.join(", ")})`);
});

describe("who can do what", () => {
  test("nobody reads or writes tickets through the API, not even the service role", async () => {
    for (const [who, c] of [...people, ["the service role", s] as const]) {
      expect((await c.from("cron_tickets").select("hash")).error, who).toBeTruthy();
      expect((await c.from("cron_tickets").insert({ hash: `\\x${"00".repeat(32)}` })).error, who).toBeTruthy();
    }
  });

  test("nobody makes a ticket, starts or stops the schedule through the API", async () => {
    const url = "http://127.0.0.1:9/api/cron";
    for (const [who, c] of [...people, ["the service role", s] as const])
      for (const [fn, args] of [["cron_wake", { p_url: url }], ["cron_start", { p_url: url }], ["cron_stop", {}]] as const)
        expect((await c.rpc(fn, args)).error?.code, `${who}: ${fn}`).toBe("42501");
  });

  test("only the service role claims a ticket or writes down a run", async () => {
    const t = ticket();
    for (const [who, c] of people)
      for (const [fn, args] of [["cron_claim", { p_ticket: t }], ["cron_run_start", { p_by: "ticket" }], ["cron_run_end", { p_id: 1, p_ok: true }]] as const)
        expect((await c.rpc(fn, args)).error?.code, `${who}: ${fn}`).toBe("42501");
    expect(await claim(t)).toBe(true);
  });

  test("a manager reads the runs, staff and visitors see none", async () => {
    const id = ok(await s.rpc("cron_run_start", { p_by: "ticket" })) as number;
    runs.push(id);
    ok({ data: true, error: (await s.rpc("cron_run_end", { p_id: id, p_ok: true })).error });
    const row = ok(await manager.from("cron_runs").select("woken_by, ok, finished_at").eq("id", id).single());
    expect(row).toMatchObject({ woken_by: "ticket", ok: true });
    expect(row.finished_at).toBeTruthy();
    expect(ok(await people[3][1].from("cron_runs").select("id"))).toEqual([]);
    expect((await anon().from("cron_runs").select("id")).error).toBeTruthy();
    expect((await manager.from("cron_runs").insert({ woken_by: "ticket" })).error).toBeTruthy();
    expect((await s.rpc("cron_run_start", { p_by: "someone" })).error).toBeTruthy();
  });
});

describe("a ticket", () => {
  test("works once", async () => {
    const t = ticket();
    expect(await claim(t)).toBe(true);
    expect(await claim(t)).toBe(false);
  });
  test("is refused after two minutes, invented, or given as its hash", async () => {
    expect(await claim(ticket("119 seconds"))).toBe(true);
    expect(await claim(ticket("121 seconds"))).toBe(false);
    expect(await claim(randomBytes(32).toString("hex"))).toBe(false);
    expect(await claim("")).toBe(false);
    const t = ticket();
    expect(await claim(sql(`select encode(${hash(t)}, 'hex')`))).toBe(false);
  });
  test("claimed ten times at once has one winner", async () => {
    const t = ticket();
    expect((await Promise.all(Array.from({ length: 10 }, () => claim(t)))).filter(Boolean)).toHaveLength(1);
  });
});

// Everything here is rolled back: pg_net sends on commit, so no call leaves and no schedule stays.
describe("the schedule", () => {
  test("the migration starts nothing", () => {
    expect(sql("select count(*) from cron.job where command like '%cron_wake%'")).toBe("0");
  });

  test("waking queues one call with a ticket whose hash alone is kept, and clears what is old", () => {
    const out = sql(`begin;
      insert into public.cron_tickets (hash, made_at) values (sha256('old'), now() - interval '8 days'), (sha256('recent'), now() - interval '6 days');
      select public.cron_wake('http://127.0.0.1:9/api/cron') as id \\gset
      select method || ' ' || url || ' ' || timeout_milliseconds from net.http_request_queue where id = :id;
      select substr(headers->>'Authorization', 8) as t from net.http_request_queue where id = :id \\gset
      select count(*) from public.cron_tickets where request_id = :id and hash = sha256(convert_to(:'t', 'UTF8'));
      select count(*) from public.cron_tickets where hash = sha256('old');
      select count(*) from public.cron_tickets where hash = sha256('recent');
      select public.cron_claim(:'t'), public.cron_claim(:'t');
      rollback;`).split("\n");
    expect(out).toEqual(["GET http://127.0.0.1:9/api/cron 310000", "1", "0", "1", "t|f"]);
  });

  test("starting twice leaves one schedule, every 15 minutes, and stopping forgets the address", () => {
    const out = sql(`begin;
      select public.cron_start('http://127.0.0.1:9/api/cron') is not null;
      select public.cron_start('http://127.0.0.1:8/api/cron') is not null;
      select schedule || ' ' || command || ' ' || active from cron.job where jobname = 'wake-site';
      select public.cron_stop(), (select count(*) from cron.job where jobname = 'wake-site');
      select public.cron_stop();
      rollback;`).split("\n");
    expect(out).toEqual(["t", "t", "*/15 * * * * select public.cron_wake('http://127.0.0.1:8/api/cron') true", "t|1", "f"]);
  });

  test.each(["", "https://site.test", "http://site.test/api/cron", "https://site.test/api/cron?x=1", "https://a@site.test/api/cron", "javascript:x"])("an address that is not the site's is refused: %j", (url) => {
    expect(() => sql(`begin; select public.cron_start('${url}'); rollback;`)).toThrow(/bad_url/);
  });
});

test("two runs at once send each message once", async () => {
  // this test's own subjects, with the real ledger: nobody else's messages are touched
  const subjects = Array.from({ length: 5 }, () => randomUUID());
  const day = new Date().toISOString();
  const db: AutomationDb = {
    async due() {
      return {
        now: day, today: day.slice(0, 10), automations: { unanswered: { on: true, wait: 24 } },
        unanswered: subjects.map((subject, i) => ({ subject, number: `D-TEST-${i}`, client: "Test CON-433", source: "contact", created_at: day })),
        quote_followup: [], late_orders: [], late_subject: day.slice(0, 10), balance_due: [], review_request: [], weekly_summary: null,
      };
    },
    claim: async (key, list) => ok(await s.rpc("automation_claim", { p_key: key, p_subjects: list })) as string[],
    async done(key, list, sent) {
      const { error } = await s.rpc("automation_done", { p_key: key, p_subjects: list, p_ok: sent, p_detail: null });
      if (error) throw error;
    },
    token: async () => null, note: async () => {}, log: async () => {}, whatsapp: async () => false,
  };
  const sender = fakeSender();
  const run = () => runAutomations({ db, sender, now: new Date(), admin: "http://site.test", track: (t) => t, atelier: { name: "Interya", email: "atelier@example.com" } });
  try {
    const reports = await Promise.all([run(), run(), run()]);
    expect(reports.reduce((n, r) => n + (r.unanswered?.sent ?? 0), 0)).toBe(5);
    const text = sender.sent.map((x) => x.text).join("\n");
    for (let i = 0; i < 5; i++) expect(text.split(`D-TEST-${i}`).length - 1, `D-TEST-${i}`).toBeGreaterThan(0);
    // each number is in exactly one message
    for (let i = 0; i < 5; i++) expect(sender.sent.filter((x) => x.text.includes(`D-TEST-${i}`))).toHaveLength(1);
    await run();
    expect(sender.sent).toHaveLength(reports.filter((r) => r.unanswered?.sent).length);
  } finally {
    sql(`delete from public.automation_sends where key = 'unanswered' and subject in (${subjects.map((x) => `'${x}'`).join(", ")})`);
  }
});
