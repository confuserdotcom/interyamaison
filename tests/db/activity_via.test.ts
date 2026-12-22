import { execFileSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { makeUser, service, signedIn, type TestUser } from "./clients";

// CON-332: the history says how a change was made, from the header `x-interya-via`

const ok = <T>({ data, error }: { data: T; error: unknown }): NonNullable<T> => { if (error) throw error; return data!; };
let staff: TestUser, token: string, client: string;

beforeAll(async () => {
  staff = await makeUser("staff");
  token = (await (await signedIn(staff)).auth.getSession()).data.session!.access_token;
  const phone = `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
  client = ok(await service().from("clients").insert({ name: "Via test", phone }).select("id").single()).id;
});

/** the same person, their requests carrying these headers */
const as = (headers: Record<string, string>): SupabaseClient =>
  createClient(process.env.TEST_SUPABASE_URL!, process.env.TEST_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}`, ...headers } },
  });

/** writes a note on the client that way, and reads back what the history says */
async function logged(headers: Record<string, string>) {
  const note = `note ${Math.random()}`;
  expect(ok(await as(headers).from("clients").update({ notes: note }).eq("id", client).select("id"))).toHaveLength(1);
  return ok(await service().from("activity").select("via, actor").eq("table_name", "clients").eq("row_id", client).eq("after->>notes", note).single());
}

describe("how a change was made", () => {
  test("the assistant's header is written down, with the person it acted for", async () => {
    expect(await logged({ "x-interya-via": "assistant" })).toEqual({ via: "assistant", actor: staff.id });
  });
  test("so are the Claude app and the system", async () => {
    expect((await logged({ "x-interya-via": "mcp" })).via).toBe("mcp");
    expect((await logged({ "x-interya-via": "system" })).via).toBe("system");
  });
  test("without the header it is the screen", async () => {
    expect(await logged({})).toEqual({ via: "screen", actor: staff.id });
  });
  test.each(["forged", "ASSISTANT", "", "assistant'; drop table activity; --"])("an unknown value (%j) is the screen, and the write goes through", async (v) => {
    expect((await logged({ "x-interya-via": v })).via).toBe("screen");
  });
  test("plain SQL writes too, with the setting missing or left empty by a pooled connection", () => {
    // rolled back: nothing stays
    const sql = `begin;
      update public.business_facts set id = id; select via from public.activity order by id desc limit 1;
      select set_config('request.headers', '', true) = '';
      update public.business_facts set id = id; select via from public.activity order by id desc limit 1;
      rollback;`;
    // the container is named after project_id in supabase/config.toml
    const out = execFileSync("docker", ["exec", "-i", "supabase_db_site", "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1"], { input: sql, encoding: "utf8" });
    expect(out.split("\n").filter((l) => l === "screen")).toHaveLength(2);
  });
  test("the person cannot write the history themselves", async () => {
    expect((await as({}).from("activity").insert({ table_name: "clients", row_id: "x", action: "insert", via: "assistant" })).error).not.toBeNull();
  });
});
