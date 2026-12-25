import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SITE_URL } from "@/lib/site";
import { sendReset } from "./actions";

vi.mock("@/lib/admin/lang-server", () => ({ adminT: async () => (s: string) => s }));

const ask = (email: string) => { const f = new FormData(); f.set("email", email); return sendReset({}, f); };

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

test("the e-mail brings the person back to the reset page, from any device", async () => {
  const fetch = vi.fn(async (_url: unknown, _init?: RequestInit) => new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fetch);
  await ask(" Nadia@B.test ");
  const [url, init] = fetch.mock.calls[0];
  expect(new URL(String(url)).searchParams.get("redirect_to")).toBe(`${SITE_URL}/admin/auth/reset`);
  const body = JSON.parse(String(init?.body));
  expect(body.email).toBe("nadia@b.test");
  // a code challenge would tie the link to the browser that asked
  expect(body.code_challenge ?? null).toBeNull();
});

test("a refusal gives the same answer, and never logs the address", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } })));
  const fine = await ask("nadia@b.test");
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ code: "over_email_send_rate_limit", msg: "nadia@b.test" }), { status: 429, headers: { "content-type": "application/json" } })));
  expect(await ask("nadia@b.test")).toEqual(fine);
  expect(log).toHaveBeenCalled();
  expect(JSON.stringify(log.mock.calls)).not.toContain("nadia");
});
