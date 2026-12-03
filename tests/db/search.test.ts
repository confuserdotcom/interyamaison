import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

type Hit = { kind: string; id: string; ref: string; title: string; subtitle: string | null; status: string | null; href: string };

let staff: TestUser;
let s: SupabaseClient;
const tail = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const phone = `+2126${tail}`;
const name = `Rechercheuse ${tail}`;
let requestNumber = "";

const search = async (c: SupabaseClient, q: string, lim = 20) => {
  const { data, error } = await c.rpc("admin_search", { q, lim });
  if (error) throw error;
  return data as Hit[];
};

beforeAll(async () => {
  staff = await makeUser("staff", "Search Staff");
  s = await signedIn(staff);
  const { data, error } = await service().rpc("submit_request", { p: { name, phone, lang: "fr", source: "contact", message: "Un miroir rond" } });
  if (error) throw error;
  requestNumber = (data as { number: string }[])[0].number;
});

describe("admin_search", () => {
  test("finds a client by phone typed the Moroccan way, with spaces and a leading 0", async () => {
    const hits = await search(s, `06 ${tail.slice(0, 2)} ${tail.slice(2, 4)} ${tail.slice(4, 6)} ${tail.slice(6)}`);
    expect(hits.some((h) => h.kind === "client" && h.title === name)).toBe(true);
  });

  test("finds a client by part of the name, ignoring case", async () => {
    const hits = await search(s, `rechercheuse ${tail.slice(0, 5)}`);
    expect(hits.find((h) => h.kind === "client")?.href).toMatch(/^\/admin\/clients\/[0-9a-f-]{36}$/);
  });

  test("finds a request by its number", async () => {
    const hits = await search(s, requestNumber);
    expect(hits[0]).toMatchObject({ kind: "request", ref: requestNumber, href: `/admin/requests/${requestNumber}` });
  });

  test("returns nothing for a query under two characters", async () => {
    expect(await search(s, " a ")).toEqual([]);
  });

  test("caps the number of hits", async () => {
    expect((await search(s, "client", 3)).length).toBeLessThanOrEqual(3);
  });

  test("is refused to a visitor", async () => {
    const { data, error } = await anon().rpc("admin_search", { q: name, lim: 20 });
    expect(error ?? (data as Hit[]).length === 0).toBeTruthy();
  });
});
