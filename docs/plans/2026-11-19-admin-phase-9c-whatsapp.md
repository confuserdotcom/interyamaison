# Phase 9c: WhatsApp at zero running cost — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Automatic WhatsApp messages through Meta's Cloud API that cost nothing to run: the client starts the conversation, everything the atelier sends inside the free 24-hour window goes by itself, and anything outside the window falls back to e-mail or the one-tap button. Paid template messages exist only behind a switch that is off.

**Architecture:** A webhook (`/api/whatsapp`) receives the client's messages, checks Meta's signature, records each message once, ties it to the client and request by phone number, and opens a "free window" for that phone. One send policy (`lib/whatsapp/policy.ts`) decides for every outgoing WhatsApp message: free text inside the window, a paid template only if the manager switched templates on, otherwise nothing (the caller falls back). Everything is off until `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_ID` are in Vercel; the one-tap `wa.me` links keep working as today.

**Tech Stack:** Next.js 16 route handlers and server actions, Supabase Postgres (security definer functions, RLS), WhatsApp Cloud API (Graph API `v21.0`), Vitest (unit + DB), CDP Chrome e2e (`scripts/e2e/browser.mjs`).

## Global Constraints

- Zero running cost by default: no message may leave as a paid template unless `automations.wa_templates.enabled` is true (default **false**).
- Free window = 24 hours after the client's **last inbound message** (Meta's customer service window). Never send free-form text outside it.
- The private client link is only ever sent to the phone number on the client's card (`wa_id` must equal the client's E.164 phone without `+`). A message that names a request from another number gets a generic reply, never the link.
- Keys only in Vercel (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`): never in the repository, the database or a chat.
- Without the keys every feature hides and the existing one-tap `wa.me` links stay exactly as they are.
- Each production migration needs the user's approval before `npx supabase db push`; one approval covers one migration.
- Every webhook message is stored once: `integration_events` has `unique (service, external_id)`; use Meta's message id (`wamid…`).
- No unofficial WhatsApp libraries (whatsapp-web.js, Baileys): they get the atelier's number banned.
- Admin copy in French; client-facing copy in French and English (client `lang`), same tone as `lib/track/messages.ts`.
- No Claude/AI attribution in commits or PRs.
- Run e2e at both widths with explicit numbers, `node scripts/e2e/x.mjs http://localhost:3187 390 844` and `… 1440 900` (in zsh, never `set -- $x`: it does not split words).

## How it works (for the reader with no context)

1. A visitor sends a request on the site (contact form or configurator). The "sent" screen now shows **Suivre sur WhatsApp**: a `wa.me` link to the atelier's number with the text `Bonjour ! Ma demande D-2026-0012` ready. The client taps send.
2. Meta calls `POST /api/whatsapp`. The handler checks `X-Hub-Signature-256`, stores the message once, finds the client by phone, finds the request (by the number in the text, else the client's latest open request), writes it into the request's history (`request_events`, kind `whatsapp`, `meta.direction = 'in'`) and sets `whatsapp_contacts.last_in_at = now()`.
   A number the atelier does not know becomes a new request with source `whatsapp`.
3. Inside the window, automatically and free: a confirmation with the client's private link (once per request, governed by the existing **Confirmation au client** switch), stage updates, the quote follow-up and the review request.
   Staff can also type replies from the request page; they go through the API instead of opening WhatsApp.
4. Outside the window, nothing goes on WhatsApp: e-mail (if the client has one) or the existing one-tap button and home-page lists, exactly as today. Unless the manager turned on **Modèles WhatsApp payants**, in which case approved templates go (a few cents each).

## File structure

- Create `lib/integrations/whatsapp.ts`: the Cloud API client (`cloudSender`), a fake (`fakeWhatsApp`), `whatsappSender()` (null without keys), `verifySignature()`, `parseWebhook()`. No business rules.
- Create `lib/integrations/whatsapp.test.ts`.
- Create `lib/whatsapp/policy.ts`: `planSend()`, the only place that decides free text vs template vs nothing. Pure, unit-tested.
- Create `lib/whatsapp/policy.test.ts`.
- Create `lib/whatsapp/messages.ts`: client texts (confirmation, generic reply), the site's ready-made message, template names and parameters.
- Create `lib/whatsapp/messages.test.ts`.
- Create `lib/whatsapp/inbound.ts`: handles one parsed webhook (store, match, auto-confirm), with injected deps.
- Create `lib/whatsapp/inbound.test.ts`.
- Create `lib/whatsapp/send.ts` (server-only): `sendWhatsApp()`, which reads the window and the switch, applies `planSend`, sends, logs and writes the history. Used by every caller.
- Create `app/api/whatsapp/route.ts`: GET (Meta's verification) and POST (events).
- Create `supabase/migrations/20261202000001_whatsapp_enums.sql`: `request_source` gains `whatsapp` (enum values must be committed before use).
- Create `supabase/migrations/20261202000002_whatsapp.sql`: `whatsapp_contacts`, `whatsapp_inbound()`, `whatsapp_window()`, the `wa_templates` automation.
- Create `tests/db/whatsapp.test.ts`.
- Modify `components/ContactForm.tsx`, `components/studio/Studio.tsx`, `lib/requestCopy.ts`: the "Suivre sur WhatsApp" button.
- Modify `app/admin/(app)/requests/[number]/page.tsx` and create `app/admin/(app)/requests/[number]/WhatsAppReply.tsx` and `app/admin/(app)/requests/whatsappActions.ts`: inbound messages in the history, a reply box while the window is open.
- Modify `lib/track/send.ts` (stage updates), `lib/automations/run.ts` + `lib/automations/db.ts` (follow-up and review request try free WhatsApp first).
- Modify `lib/automations/labels.ts`, `lib/integrations/registry.ts`, `scripts/check-client-secrets.mjs`, `lib/requests/labels.ts`, `docs/admin-setup.md`.
- Create `scripts/e2e/whatsapp-fake.mjs` and `scripts/e2e/whatsapp.mjs`.

---

### Task 1: The Cloud API adapter

**Files:**
- Create: `lib/integrations/whatsapp.ts`
- Test: `lib/integrations/whatsapp.test.ts`

**Interfaces:**
- Produces:
  - `type WaText = { to: string; text: string }`, where `to` is digits only, no `+`;
  - `type WaTemplate = { to: string; name: string; lang: "fr" | "en"; params: string[] }`;
  - `interface WhatsAppSender { text(m: WaText): Promise<{ id: string }>; template(m: WaTemplate): Promise<{ id: string }> }`;
  - `cloudSender(token, phoneId, fetchImpl?, api?)`;
  - `fakeWhatsApp(): WhatsAppSender & { sent: (WaText | WaTemplate)[] }`;
  - `whatsappSender(): WhatsAppSender | null`;
  - `verifySignature(raw: string, header: string | null, secret: string | undefined): boolean`;
  - `type WaInbound = { id: string; from: string; name: string | null; text: string; at: string }`;
  - `type WaStatus = { id: string; status: "sent" | "delivered" | "read" | "failed"; to: string; error?: string }`;
  - `parseWebhook(body: unknown): { messages: WaInbound[]; statuses: WaStatus[] }`;
  - `waDigits(e164: string): string`.

- [ ] **Step 1: Write the failing tests**

```ts
// lib/integrations/whatsapp.test.ts
import { createHmac } from "node:crypto";
import { describe, expect, test } from "vitest";
import { cloudSender, fakeWhatsApp, localWaApi, parseWebhook, verifySignature, waDigits } from "./whatsapp";

describe("cloudSender", () => {
  test("sends free text and templates to the phone's messages endpoint, with the token", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ messages: [{ id: "wamid.1" }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const s = cloudSender("TOKEN", "123", f, "https://graph.test");
    expect(await s.text({ to: "212612345678", text: "Bonjour" })).toEqual({ id: "wamid.1" });
    await s.template({ to: "212612345678", name: "order_update", lang: "fr", params: ["Sara", "C-2026-0001"] });
    expect(calls[0].url).toBe("https://graph.test/v21.0/123/messages");
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer TOKEN");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ messaging_product: "whatsapp", to: "212612345678", type: "text", text: { body: "Bonjour", preview_url: true } });
    expect(JSON.parse(String(calls[1].init.body))).toEqual({
      messaging_product: "whatsapp", to: "212612345678", type: "template",
      template: { name: "order_update", language: { code: "fr" }, components: [{ type: "body", parameters: [{ type: "text", text: "Sara" }, { type: "text", text: "C-2026-0001" }] }] },
    });
  });

  test("an error from Meta throws with its status", async () => {
    const f = (async () => new Response('{"error":{"message":"bad"}}', { status: 400 })) as unknown as typeof fetch;
    await expect(cloudSender("T", "1", f).text({ to: "2126", text: "x" })).rejects.toThrow("400");
  });

  test("the fake keeps what it sent", async () => {
    const w = fakeWhatsApp();
    expect(await w.text({ to: "1", text: "a" })).toEqual({ id: "wamid.fake-1" });
    expect(w.sent).toHaveLength(1);
  });

  test("only localhost may replace Meta's address", () => {
    expect(localWaApi("http://localhost:3197")).toBe("http://localhost:3197");
    expect(localWaApi("https://evil.example")).toBe("https://graph.facebook.com");
    expect(localWaApi(undefined)).toBe("https://graph.facebook.com");
  });
});

describe("verifySignature", () => {
  const secret = "app-secret-1234567890";
  const raw = '{"object":"whatsapp_business_account"}';
  const good = `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
  test("accepts Meta's HMAC of the raw body, refuses anything else", () => {
    expect(verifySignature(raw, good, secret)).toBe(true);
    expect(verifySignature(raw + " ", good, secret)).toBe(false);
    expect(verifySignature(raw, "sha256=00", secret)).toBe(false);
    expect(verifySignature(raw, null, secret)).toBe(false);
    expect(verifySignature(raw, good, undefined)).toBe(false);
  });
});

describe("parseWebhook", () => {
  test("reads text messages and delivery statuses, skips the rest", () => {
    const body = { object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: {
      contacts: [{ wa_id: "212612345678", profile: { name: "Sara L." } }],
      messages: [
        { id: "wamid.A", from: "212612345678", timestamp: "1763550000", type: "text", text: { body: "Bonjour ! Ma demande D-2026-0012" } },
        { id: "wamid.B", from: "212612345678", timestamp: "1763550060", type: "image", image: { id: "x" } },
      ],
      statuses: [{ id: "wamid.OUT", status: "failed", recipient_id: "212612345678", errors: [{ title: "Re-engagement message" }] }],
    } }] }] };
    expect(parseWebhook(body)).toEqual({
      messages: [
        { id: "wamid.A", from: "212612345678", name: "Sara L.", text: "Bonjour ! Ma demande D-2026-0012", at: new Date(1763550000 * 1000).toISOString() },
        { id: "wamid.B", from: "212612345678", name: "Sara L.", text: "[image]", at: new Date(1763550060 * 1000).toISOString() },
      ],
      statuses: [{ id: "wamid.OUT", status: "failed", to: "212612345678", error: "Re-engagement message" }],
    });
    expect(parseWebhook({ nope: 1 })).toEqual({ messages: [], statuses: [] });
  });

  test("waDigits drops the plus", () => expect(waDigits("+212612345678")).toBe("212612345678"));
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run lib/integrations/whatsapp.test.ts`
Expected: FAIL, `Failed to resolve import "./whatsapp"`.

- [ ] **Step 3: Write the adapter**

```ts
// lib/integrations/whatsapp.ts
import { createHmac, timingSafeEqual } from "node:crypto";
import { IntegrationError } from "./types";

export type WaText = { to: string; text: string };
export type WaTemplate = { to: string; name: string; lang: "fr" | "en"; params: string[] };
export interface WhatsAppSender {
  text(m: WaText): Promise<{ id: string }>;
  template(m: WaTemplate): Promise<{ id: string }>;
}
export type WaInbound = { id: string; from: string; name: string | null; text: string; at: string };
export type WaStatus = { id: string; status: "sent" | "delivered" | "read" | "failed"; to: string; error?: string };

const GRAPH = "https://graph.facebook.com";
export const waDigits = (e164: string) => e164.replace(/^\+/, "");

export function cloudSender(token: string, phoneId: string, fetchImpl: typeof fetch = fetch, api = GRAPH): WhatsAppSender {
  const post = async (payload: Record<string, unknown>) => {
    const r = await fetchImpl(`${api}/v21.0/${phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
    });
    if (!r.ok) throw new IntegrationError("whatsapp", `${r.status} ${(await r.text()).slice(0, 300)}`);
    const j = (await r.json()) as { messages?: { id: string }[] };
    return { id: j.messages?.[0]?.id ?? "" };
  };
  return {
    text: (m) => post({ to: m.to, type: "text", text: { body: m.text, preview_url: true } }),
    template: (m) => post({
      to: m.to, type: "template",
      template: { name: m.name, language: { code: m.lang }, components: [{ type: "body", parameters: m.params.map((text) => ({ type: "text", text })) }] },
    }),
  };
}

export function fakeWhatsApp(): WhatsAppSender & { sent: (WaText | WaTemplate)[] } {
  const sent: (WaText | WaTemplate)[] = [];
  const keep = async (m: WaText | WaTemplate) => { sent.push(m); return { id: `wamid.fake-${sent.length}` }; };
  return { sent, text: keep, template: keep };
}

/** a stand-in for Meta in the browser tests: only ever on this machine */
export const localWaApi = (u: string | undefined) => (u && /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/.test(u) ? u : GRAPH);

/** the real sender when this deployment has the keys, otherwise null (features then hide) */
export function whatsappSender(): WhatsAppSender | null {
  const token = process.env.WHATSAPP_TOKEN, phone = process.env.WHATSAPP_PHONE_ID;
  return token && phone ? cloudSender(token, phone, fetch, localWaApi(process.env.WHATSAPP_API_URL)) : null;
}

/** Meta signs each webhook body with the app secret (X-Hub-Signature-256: sha256=<hex>) */
export function verifySignature(raw: string, header: string | null, secret: string | undefined): boolean {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const a = Buffer.from(header.slice(7), "hex"), b = createHmac("sha256", secret).update(raw).digest();
  return a.length === b.length && timingSafeEqual(a, b);
}

type Raw = { entry?: { changes?: { value?: {
  contacts?: { wa_id?: string; profile?: { name?: string } }[];
  messages?: { id?: string; from?: string; timestamp?: string; type?: string; text?: { body?: string }; button?: { text?: string } }[];
  statuses?: { id?: string; status?: string; recipient_id?: string; errors?: { title?: string }[] }[];
} }[] }[] };

/** what the atelier needs from Meta's envelope: messages (text, or [type]) and delivery statuses */
export function parseWebhook(body: unknown): { messages: WaInbound[]; statuses: WaStatus[] } {
  const messages: WaInbound[] = [], statuses: WaStatus[] = [];
  for (const e of (body as Raw)?.entry ?? []) for (const c of e.changes ?? []) {
    const v = c.value ?? {};
    const names = new Map((v.contacts ?? []).map((x) => [x.wa_id, x.profile?.name ?? null]));
    for (const m of v.messages ?? []) {
      if (!m.id || !m.from) continue;
      const text = m.type === "text" ? (m.text?.body ?? "") : m.type === "button" ? (m.button?.text ?? "") : `[${m.type ?? "message"}]`;
      messages.push({ id: m.id, from: m.from, name: names.get(m.from) ?? null, text: text.slice(0, 4000), at: new Date(Number(m.timestamp) * 1000).toISOString() });
    }
    for (const s of v.statuses ?? []) {
      if (!s.id || !s.recipient_id || !["sent", "delivered", "read", "failed"].includes(s.status ?? "")) continue;
      statuses.push({ id: s.id, status: s.status as WaStatus["status"], to: s.recipient_id, ...(s.errors?.[0]?.title ? { error: s.errors[0].title } : {}) });
    }
  }
  return { messages, statuses };
}
```

- [ ] **Step 4: Run the tests**

Run: `npx vitest run lib/integrations/whatsapp.test.ts`
Expected: PASS (7 tests). If `IntegrationError` takes other arguments, open `lib/integrations/types.ts` and match its constructor.

- [ ] **Step 5: Register the keys and keep them out of the browser**

In `lib/integrations/registry.ts`, change the whatsapp line to:
```ts
  { id: "whatsapp", label: "WhatsApp automatique (Meta)", envs: ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_ID", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"], phase: 9 },
```
In `scripts/check-client-secrets.mjs`, add `"WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"` to `SECRET_NAMES`.
Run: `npm run check:secrets`. Expected: `ok: … browser files clean`.

- [ ] **Step 6: Commit**

```bash
git add lib/integrations/whatsapp.ts lib/integrations/whatsapp.test.ts lib/integrations/registry.ts scripts/check-client-secrets.mjs
git commit -m "WhatsApp Cloud API adapter: sender, fake, signature check, webhook parser"
```

---

### Task 2: Database: contacts, the free window, inbound messages

**Files:**
- Create: `supabase/migrations/20261202000001_whatsapp_enums.sql`
- Create: `supabase/migrations/20261202000002_whatsapp.sql`
- Modify: `lib/requests/labels.ts` (SOURCE gains `whatsapp: "WhatsApp"`)
- Modify: `lib/automations/labels.ts` (the `wa_templates` entry)
- Regenerate: `lib/db/types.ts` (`npm run db:types`)
- Test: `tests/db/whatsapp.test.ts`

**Interfaces:**
- Produces (SQL, service role only unless noted):
  - `whatsapp_contacts (phone text primary key /* E.164 */, name text, last_in_at timestamptz, last_out_at timestamptz, created_at timestamptz)`, readable by the team.
  - `whatsapp_inbound(p_msg jsonb) returns jsonb`. `p_msg` is `{ id, from, name, text, at }` (a `WaInbound`). It returns:
    - `{ duplicate: true }` when the message was already stored;
    - otherwise `{ duplicate: false, request_id, number, client_id, created, named, lang, client, has_email }`:
      - `created`: a new request was made for an unknown number;
      - `named`: the text named this request's number and the phone matches its client.
  - `whatsapp_window(p_phone text, p_now timestamptz) returns timestamptz`: when the free window closes, or null when it is closed.
  - `automations` row `wa_templates` (enabled **false**, wait 0).
  - `request_source` enum value `whatsapp`.

- [ ] **Step 1: The enum migration (its own file: Postgres cannot use a new enum value in the transaction that adds it)**

```sql
-- supabase/migrations/20261202000001_whatsapp_enums.sql
-- Phase 9c: a client who first writes on WhatsApp becomes a request like any other.
alter type public.request_source add value if not exists 'whatsapp';
```

- [ ] **Step 2: Write the failing DB tests**

```ts
// tests/db/whatsapp.test.ts
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => { if (r.error) throw r.error; return r.data as NonNullable<T>; };
const digits = () => `2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const inbound = (from: string, text: string, id = `wamid.${Math.random().toString(36).slice(2)}`, at = new Date().toISOString()) =>
  service().rpc("whatsapp_inbound", { p_msg: { id, from, name: "Sara L.", text, at } });
type In = { duplicate: boolean; request_id?: string; number?: string; created?: boolean; named?: boolean; lang?: string; has_email?: boolean };

let staff: TestUser;
let saved: boolean | null = null;
beforeAll(async () => {
  staff = await makeUser("staff", "Vendeuse WhatsApp");
  saved = ok(await service().from("automations").select("enabled").eq("id", "wa_templates").single()).enabled;
});
afterAll(async () => { if (saved !== null) await service().from("automations").update({ enabled: saved }).eq("id", "wa_templates"); });

describe("whatsapp", () => {
  test("a message naming the client's own request goes into its history and opens the window", async () => {
    const from = digits();
    const r = (ok(await service().rpc("submit_request", { p: { name: "Sara Lamrani", phone: `+${from}`, lang: "en", source: "contact", message: "Bonjour", email: "s@example.com" } })) as { id: string; number: string }[])[0];
    const got = ok(await inbound(from, `Hello! My request ${r.number}`, "wamid.T1")) as In;
    expect(got).toMatchObject({ duplicate: false, request_id: r.id, number: r.number, created: false, named: true, lang: "en", has_email: true });
    // Meta sends the same message twice: stored once
    expect(ok(await inbound(from, `Hello! My request ${r.number}`, "wamid.T1"))).toEqual({ duplicate: true });
    const ev = ok(await service().from("request_events").select("kind, body, meta").eq("request_id", r.id).eq("kind", "whatsapp"));
    expect(ev).toEqual([{ kind: "whatsapp", body: `Hello! My request ${r.number}`, meta: { direction: "in", wamid: "wamid.T1", name: "Sara L." } }]);
    const until = ok(await service().rpc("whatsapp_window", { p_phone: `+${from}`, p_now: new Date().toISOString() })) as string;
    expect(new Date(until).getTime()).toBeGreaterThan(Date.now() + 23 * 3_600_000);
    // 25 hours later the window is closed
    expect((await service().rpc("whatsapp_window", { p_phone: `+${from}`, p_now: new Date(Date.now() + 25 * 3_600_000).toISOString() })).data).toBeNull();
  });

  test("a number naming someone else's request is not tied to it", async () => {
    const owner = digits(), stranger = digits();
    const r = (ok(await service().rpc("submit_request", { p: { name: "Karim", phone: `+${owner}`, lang: "fr", source: "contact", message: "x" } })) as { id: string; number: string }[])[0];
    const got = ok(await inbound(stranger, `Ma demande ${r.number}`)) as In;
    expect(got.named).toBe(false);
    expect(got.request_id).not.toBe(r.id);
    expect(got.created).toBe(true);
  });

  test("an unknown number becomes a new WhatsApp request; a known one joins its latest open request", async () => {
    const from = digits();
    const first = ok(await inbound(from, "Bonjour, vous faites des miroirs ronds ?")) as In;
    expect(first).toMatchObject({ created: true, named: false });
    const q = ok(await service().from("requests").select("source, status, message, clients(phone, name)").eq("id", first.request_id!).single());
    expect(q).toMatchObject({ source: "whatsapp", status: "new", message: "Bonjour, vous faites des miroirs ronds ?", clients: { phone: `+${from}`, name: "Sara L." } });
    const second = ok(await inbound(from, "Et en 80 cm ?")) as In;
    expect(second).toMatchObject({ created: false, request_id: first.request_id });
  });

  test("the team reads contacts; the browser cannot call the functions; templates are off by default", async () => {
    const s = await signedIn(staff);
    expect((await s.from("whatsapp_contacts").select("phone").limit(1)).error).toBeNull();
    expect((await anon().from("whatsapp_contacts").select("phone")).error).toBeTruthy();
    expect((await s.rpc("whatsapp_inbound", { p_msg: { id: "x", from: "1", text: "x", at: new Date().toISOString() } })).error).toBeTruthy();
    expect((await anon().rpc("whatsapp_window", { p_phone: "+1", p_now: new Date().toISOString() })).error).toBeTruthy();
    const t = ok(await service().from("automations").select("enabled, wait").eq("id", "wa_templates").single());
    expect(t).toEqual({ enabled: false, wait: 0 });
  });
});
```

- [ ] **Step 3: Write the main migration**

```sql
-- supabase/migrations/20261202000002_whatsapp.sql
-- Phase 9c: WhatsApp at zero running cost. The client writes first; that opens Meta's free
-- 24-hour window, inside which the atelier may send anything for free. Outside it, nothing
-- goes on WhatsApp unless the manager turns paid templates on (wa_templates, off).

create table public.whatsapp_contacts (
  phone text primary key check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  name text check (char_length(name) <= 120),
  last_in_at timestamptz,
  last_out_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.whatsapp_contacts enable row level security;
create policy "team reads whatsapp contacts" on public.whatsapp_contacts
  for select to authenticated using (public.auth_role() is not null);
revoke all on public.whatsapp_contacts from anon, authenticated;
grant select on public.whatsapp_contacts to authenticated;

-- when the free window closes for this phone, or null when it is closed
create function public.whatsapp_window(p_phone text, p_now timestamptz) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case when c.last_in_at > p_now - interval '24 hours' then c.last_in_at + interval '24 hours' end
    from public.whatsapp_contacts c where c.phone = p_phone
$$;

-- One message from a client: stored once, tied to the client and a request, window opened.
create function public.whatsapp_inbound(p_msg jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id text := p_msg ->> 'id';
  v_phone text := '+' || regexp_replace(coalesce(p_msg ->> 'from', ''), '\D', '', 'g');
  v_text text := left(coalesce(p_msg ->> 'text', ''), 4000);
  v_name text := left(nullif(btrim(p_msg ->> 'name'), ''), 120);
  v_at timestamptz := coalesce((p_msg ->> 'at')::timestamptz, now());
  v_num text := substring(v_text from '[A-Z]-\d{4}-\d{4}');
  c public.clients; r public.requests; created boolean := false; named boolean := false;
begin
  if v_id is null or v_phone !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'bad_message' using errcode = '22023'; end if;
  insert into public.integration_events (service, direction, kind, ok, external_id, detail)
  values ('whatsapp', 'in', 'message', true, v_id, jsonb_build_object('from', v_phone))
  on conflict (service, external_id) do nothing;
  if not found then return jsonb_build_object('duplicate', true); end if;

  insert into public.whatsapp_contacts as w (phone, name, last_in_at) values (v_phone, v_name, v_at)
  on conflict (phone) do update set last_in_at = greatest(w.last_in_at, excluded.last_in_at), name = coalesce(excluded.name, w.name);

  select * into c from public.clients where phone = v_phone;
  if c.id is not null and v_num is not null then
    select * into r from public.requests where number = v_num and client_id = c.id;
    named := r.id is not null;
  end if;
  if r.id is null and c.id is not null then
    select * into r from public.requests where client_id = c.id and status not in ('spam', 'closed', 'lost')
     order by created_at desc limit 1;
  end if;
  if r.id is null then
    -- a number the atelier does not know (or no open request): a new request, like the site's
    select * into r from public.requests where id = (
      select (x ->> 'id')::uuid from jsonb_array_elements(public.submit_request(jsonb_build_object(
        'name', coalesce(v_name, c.name, 'Client WhatsApp'), 'phone', v_phone, 'source', 'whatsapp',
        'message', v_text, 'lang', coalesce(c.lang, 'fr'), 'consent', true))) x limit 1);
    created := true;
    select * into c from public.clients where id = r.client_id;
  end if;

  insert into public.request_events (request_id, actor, kind, body, meta)
  values (r.id, null, 'whatsapp', v_text, jsonb_build_object('direction', 'in', 'wamid', v_id, 'name', v_name));

  return jsonb_build_object('duplicate', false, 'request_id', r.id, 'number', r.number, 'client_id', c.id,
    'created', created, 'named', named, 'lang', coalesce(c.lang, 'fr'), 'client', c.name, 'has_email', c.email is not null);
end $$;

revoke execute on function public.whatsapp_window(text, timestamptz) from public, anon, authenticated;
revoke execute on function public.whatsapp_inbound(jsonb) from public, anon, authenticated;
grant execute on function public.whatsapp_window(text, timestamptz) to service_role;
grant execute on function public.whatsapp_inbound(jsonb) to service_role;

-- Paid templates: off. When on, messages outside the free window go as approved templates.
alter table public.automations drop constraint automations_id_check;
alter table public.automations add constraint automations_id_check
  check (id in ('auto_reply', 'unanswered', 'quote_followup', 'late_orders', 'balance_due', 'weekly_summary', 'review_request', 'wa_templates'));
insert into public.automations (id, enabled, wait) values ('wa_templates', false, 0);
```

Before running, check three things against the real schema:
1. `submit_request`'s signature, return shape and required keys (`supabase/migrations/20261119000001_requests.sql`, near line 160). If it rate-limits by `ip_hash`, pass none: service calls skip the limit when `ip_hash` is absent; confirm in that function.
2. The `request_status` values (`docker exec supabase_db_site psql -U postgres -qtc "select enum_range(null::public.request_status)"`). Replace `'closed', 'lost'` with the real "finished" values.
3. That `automations_id_check` still lists `review_request` (phase 9b adds it). If 9b is not merged yet, drop `'review_request'` from the list.

- [ ] **Step 4: Apply locally, regenerate types, run the tests**

Run:
```bash
export npm_config_cache=$TMPDIR/npm-cache
npx supabase migration up
npm run db:types
npx vitest run -c vitest.db.config.ts tests/db/whatsapp.test.ts
```
Expected: 4 passed.

- [ ] **Step 5: Labels**

In `lib/requests/labels.ts`: `export const SOURCE = { configurator: "Configurateur", contact: "Contact", pro: "Pro", whatsapp: "WhatsApp" } as const;`

In `lib/automations/labels.ts`, add before `weekly_summary`:
```ts
  wa_templates: { title: "Modèles WhatsApp payants", text: "Éteint, rien n'est payant : WhatsApp ne part que dans les 24 h qui suivent un message du client, sinon par e-mail ou par le bouton WhatsApp. Allumé, les messages hors de ces 24 h partent en modèles approuvés par Meta, à quelques centimes chacun.", unit: null },
```
Then run `npx vitest run -c vitest.db.config.ts tests/db/automations.test.ts`, and update the job count it expects to 8.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/20261202000001_whatsapp_enums.sql supabase/migrations/20261202000002_whatsapp.sql tests/db/whatsapp.test.ts tests/db/automations.test.ts lib/db/types.ts lib/requests/labels.ts lib/automations/labels.ts
git commit -m "WhatsApp: contacts, free window, inbound messages into the request history"
```

---

### Task 3: The send policy and the texts

**Files:**
- Create: `lib/whatsapp/policy.ts`, `lib/whatsapp/messages.ts`
- Test: `lib/whatsapp/policy.test.ts`, `lib/whatsapp/messages.test.ts`

**Interfaces:**
- Produces:
  - `planSend(p: { windowUntil: string | null; now: Date; templatesOn: boolean; template: { name: string; params: string[] } | null }): { mode: "text" } | { mode: "template"; name: string; params: string[] } | { mode: "none"; reason: "closed" }`;
  - `confirmText(p: { lang: string; client: string; atelier: string; number: string; url: string | null }): string`;
  - `genericReply(p: { lang: string; atelier: string }): string`;
  - `siteMessage(p: { lang: "fr" | "en"; number: string }): string`;
  - `TEMPLATES`: `{ order_update: (n, stage) => params, quote_followup: …, review_request: … }`, the names the manager must get approved in Meta.

- [ ] **Step 1: Failing tests**

```ts
// lib/whatsapp/policy.test.ts
import { describe, expect, test } from "vitest";
import { planSend } from "./policy";

const now = new Date("2026-12-01T10:00:00Z");
const tpl = { name: "order_update", params: ["Sara", "C-2026-0001"] };

describe("planSend", () => {
  test("inside the window: free text", () => {
    expect(planSend({ windowUntil: "2026-12-01T20:00:00Z", now, templatesOn: false, template: tpl })).toEqual({ mode: "text" });
  });
  test("outside the window, templates off (the default): nothing, so nothing is paid", () => {
    expect(planSend({ windowUntil: null, now, templatesOn: false, template: tpl })).toEqual({ mode: "none", reason: "closed" });
    expect(planSend({ windowUntil: "2026-12-01T09:59:59Z", now, templatesOn: false, template: tpl })).toEqual({ mode: "none", reason: "closed" });
  });
  test("outside the window, templates on: the approved template", () => {
    expect(planSend({ windowUntil: null, now, templatesOn: true, template: tpl })).toEqual({ mode: "template", ...tpl });
  });
  test("templates on but no template for this message: nothing", () => {
    expect(planSend({ windowUntil: null, now, templatesOn: true, template: null })).toEqual({ mode: "none", reason: "closed" });
  });
});
```

```ts
// lib/whatsapp/messages.test.ts
import { describe, expect, test } from "vitest";
import { confirmText, genericReply, siteMessage } from "./messages";

describe("whatsapp texts", () => {
  test("the site's ready message names the request", () => {
    expect(siteMessage({ lang: "fr", number: "D-2026-0012" })).toBe("Bonjour ! Ma demande D-2026-0012");
    expect(siteMessage({ lang: "en", number: "D-2026-0012" })).toBe("Hello! My request D-2026-0012");
  });
  test("the confirmation has the link when there is one, in the client's language", () => {
    const fr = confirmText({ lang: "fr", client: "Sara Lamrani", atelier: "Interya", number: "D-2026-0012", url: "https://interya.ma/suivi/abc" });
    expect(fr).toContain("Bonjour Sara");
    expect(fr).toContain("https://interya.ma/suivi/abc");
    const en = confirmText({ lang: "en", client: "Sara", atelier: "Interya", number: "D-2026-0012", url: null });
    expect(en).toContain("Hello Sara");
    expect(en).not.toContain("http");
  });
  test("the generic reply never carries a link", () => {
    expect(genericReply({ lang: "fr", atelier: "Interya" })).not.toContain("http");
  });
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run lib/whatsapp`. Expected: FAIL, the modules don't exist yet.

- [ ] **Step 3: Write the policy and the texts**

```ts
// lib/whatsapp/policy.ts
export type Plan = { mode: "text" } | { mode: "template"; name: string; params: string[] } | { mode: "none"; reason: "closed" };

/**
 * The one rule that keeps WhatsApp free: free text only inside the 24 h window the client
 * opened; outside it, a paid template only when the manager switched templates on.
 */
export function planSend(p: { windowUntil: string | null; now: Date; templatesOn: boolean; template: { name: string; params: string[] } | null }): Plan {
  if (p.windowUntil && new Date(p.windowUntil).getTime() > p.now.getTime()) return { mode: "text" };
  if (p.templatesOn && p.template) return { mode: "template", name: p.template.name, params: p.template.params };
  return { mode: "none", reason: "closed" };
}
```

```ts
// lib/whatsapp/messages.ts
import { firstName } from "@/lib/requests/templates";

/** what the site's button writes for the client, so the webhook finds the request */
export const siteMessage = (p: { lang: "fr" | "en"; number: string }) =>
  p.lang === "en" ? `Hello! My request ${p.number}` : `Bonjour ! Ma demande ${p.number}`;

/** the automatic answer to the client's first message about a request (free, inside the window) */
export function confirmText(p: { lang: string; client: string; atelier: string; number: string; url: string | null }): string {
  const name = firstName(p.client);
  if (p.lang === "en") {
    return `Hello ${name}, this is the ${p.atelier} workshop. We have your request ${p.number} and will answer you here soon.` +
      (p.url ? `\n\nYour private page, to follow it at any time:\n${p.url}` : "");
  }
  return `Bonjour ${name}, ici l'atelier ${p.atelier}. Nous avons bien votre demande ${p.number} et nous vous répondons ici très vite.` +
    (p.url ? `\n\nVotre page privée, pour la suivre à tout moment :\n${p.url}` : "");
}

/** to a number that named a request that is not theirs, or a new contact: no link, ever */
export const genericReply = (p: { lang: string; atelier: string }) =>
  p.lang === "en"
    ? `Hello, this is the ${p.atelier} workshop. Thank you for your message, we will answer you here soon.`
    : `Bonjour, ici l'atelier ${p.atelier}. Merci pour votre message, nous vous répondons ici très vite.`;

/** Templates to get approved in Meta (category "utility") before switching paid templates on. */
export const TEMPLATES = {
  order_update: (client: string, number: string, stage: string) => ({ name: "order_update", params: [firstName(client), number, stage] }),
  quote_followup: (client: string, number: string) => ({ name: "quote_followup", params: [firstName(client), number] }),
  review_request: (client: string, number: string) => ({ name: "review_request", params: [firstName(client), number] }),
};
```

- [ ] **Step 4: Run the tests.** `npx vitest run lib/whatsapp`. Expected: 7 passed.

- [ ] **Step 5: Commit**

```bash
git add lib/whatsapp/policy.ts lib/whatsapp/policy.test.ts lib/whatsapp/messages.ts lib/whatsapp/messages.test.ts
git commit -m "WhatsApp send policy: free text inside the window, templates only when switched on"
```

---

### Task 4: `sendWhatsApp()` and the webhook

**Files:**
- Create: `lib/whatsapp/send.ts` (server-only), `lib/whatsapp/inbound.ts`, `app/api/whatsapp/route.ts`
- Test: `lib/whatsapp/inbound.test.ts`

**Interfaces:**
- Consumes:
  - Task 1: `WhatsAppSender`, `whatsappSender`, `verifySignature`, `parseWebhook`, `WaInbound`, `waDigits`;
  - Task 2: `whatsapp_inbound`, `whatsapp_window`, `automations.wa_templates`;
  - Task 3: `planSend`, `confirmText`, `genericReply`.
- Produces:
  - `sendWhatsApp(p: { phone: string; text: string; template: { name: string; params: string[] } | null; on: { request: string } | { order: string }; now?: Date }): Promise<{ sent: boolean; id?: string; mode?: "text" | "template" }>`. It never throws; `sent: false` means "fall back to e-mail or one tap".
  - `handleInbound(m: WaInbound, deps: InboundDeps): Promise<"duplicate" | "confirmed" | "generic" | "stored">`.
  - `InboundDeps = { store(m): Promise<StoreResult>; claimConfirm(requestId): Promise<boolean>; autoReplyOn(): Promise<boolean>; link(requestId): Promise<string | null>; send(phone, text, requestId): Promise<boolean>; atelier: string }`.

- [ ] **Step 1: Failing tests for the inbound decision**

```ts
// lib/whatsapp/inbound.test.ts
import { describe, expect, test } from "vitest";
import { type InboundDeps, handleInbound } from "./inbound";

const msg = { id: "wamid.1", from: "212612345678", name: "Sara", text: "Bonjour ! Ma demande D-2026-0012", at: "2026-12-01T10:00:00Z" };
function deps(over: Partial<InboundDeps> = {}, store: Record<string, unknown> = {}) {
  const sent: { phone: string; text: string }[] = [];
  const claimed = new Set<string>();
  const d: InboundDeps & { sent: typeof sent } = {
    sent, atelier: "Interya",
    async store() { return { duplicate: false, request_id: "r1", number: "D-2026-0012", created: false, named: true, lang: "fr", client: "Sara Lamrani", ...store } as never; },
    async claimConfirm(id) { if (claimed.has(id)) return false; claimed.add(id); return true; },
    async autoReplyOn() { return true; },
    async link() { return "https://interya.ma/suivi/abc"; },
    async send(phone, text) { sent.push({ phone, text }); return true; },
    ...over,
  };
  return d;
}

describe("handleInbound", () => {
  test("the client's own request: one confirmation with the private link", async () => {
    const d = deps();
    expect(await handleInbound(msg, d)).toBe("confirmed");
    expect(d.sent).toHaveLength(1);
    expect(d.sent[0].phone).toBe("+212612345678");
    expect(d.sent[0].text).toContain("https://interya.ma/suivi/abc");
    // the next message on the same request: stored, no second confirmation
    expect(await handleInbound({ ...msg, id: "wamid.2" }, d)).toBe("stored");
    expect(d.sent).toHaveLength(1);
  });
  test("Meta's retry of the same message does nothing", async () => {
    expect(await handleInbound(msg, deps({}, { duplicate: true }))).toBe("duplicate");
  });
  test("a request that is not theirs, or a new contact: the generic reply, never the link", async () => {
    const d = deps({}, { named: false, created: true });
    expect(await handleInbound(msg, d)).toBe("generic");
    expect(d.sent[0].text).not.toContain("http");
  });
  test("the confirmation switch off: stored only", async () => {
    const d = deps({ async autoReplyOn() { return false; } });
    expect(await handleInbound(msg, d)).toBe("stored");
    expect(d.sent).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run them and see them fail.** `npx vitest run lib/whatsapp/inbound.test.ts`. Expected: FAIL, the module doesn't exist yet.

- [ ] **Step 3: Write `inbound.ts`**

```ts
// lib/whatsapp/inbound.ts
import type { WaInbound } from "@/lib/integrations/whatsapp";
import { confirmText, genericReply } from "./messages";

export type StoreResult = { duplicate: true } | {
  duplicate: false; request_id: string; number: string; created: boolean; named: boolean; lang: string; client: string;
};
export type InboundDeps = {
  store(m: WaInbound): Promise<StoreResult>;
  /** once per request: the ledger (automation_sends, key auto_reply, subject "wa:<request id>") */
  claimConfirm(requestId: string): Promise<boolean>;
  autoReplyOn(): Promise<boolean>;
  link(requestId: string): Promise<string | null>;
  send(phone: string, text: string, requestId: string): Promise<boolean>;
  atelier: string;
};

/** one client message: stored once; the first one about a request gets a free answer */
export async function handleInbound(m: WaInbound, d: InboundDeps): Promise<"duplicate" | "confirmed" | "generic" | "stored"> {
  const r = await d.store(m);
  if (r.duplicate) return "duplicate";
  if (!(await d.autoReplyOn())) return "stored";
  if (!(await d.claimConfirm(r.request_id))) return "stored";
  const phone = `+${m.from}`;
  if (r.named) {
    const url = await d.link(r.request_id);
    await d.send(phone, confirmText({ lang: r.lang, client: r.client, atelier: d.atelier, number: r.number, url }), r.request_id);
    return "confirmed";
  }
  await d.send(phone, genericReply({ lang: r.lang, atelier: d.atelier }), r.request_id);
  return "generic";
}
```

- [ ] **Step 4: Write `send.ts` (server-only)**

```ts
// lib/whatsapp/send.ts
import "server-only";
import { waDigits, whatsappSender } from "@/lib/integrations/whatsapp";
import { supabaseService } from "@/lib/supabase/service";
import { planSend } from "./policy";

/**
 * Every WhatsApp message the atelier sends goes through here. Never throws: `sent: false`
 * tells the caller to use e-mail or the one-tap button instead. Free unless templates are on.
 */
export async function sendWhatsApp(p: {
  phone: string; text: string; template: { name: string; params: string[] } | null;
  on: { request: string } | { order: string }; now?: Date;
}): Promise<{ sent: boolean; id?: string; mode?: "text" | "template" }> {
  const wa = whatsappSender();
  if (!wa) return { sent: false };
  const svc = supabaseService();
  const now = p.now ?? new Date();
  try {
    const [{ data: until }, { data: t }] = await Promise.all([
      svc.rpc("whatsapp_window", { p_phone: p.phone, p_now: now.toISOString() }),
      svc.from("automations").select("enabled").eq("id", "wa_templates").maybeSingle(),
    ]);
    const plan = planSend({ windowUntil: (until as string | null) ?? null, now, templatesOn: !!t?.enabled, template: p.template });
    if (plan.mode === "none") return { sent: false };
    const to = waDigits(p.phone);
    const { id } = plan.mode === "text" ? await wa.text({ to, text: p.text }) : await wa.template({ to, name: plan.name, lang: "fr", params: plan.params });
    await svc.from("integration_events").insert({ service: "whatsapp", direction: "out", kind: plan.mode, ok: true, external_id: id, detail: { to: p.phone } });
    await svc.from("whatsapp_contacts").update({ last_out_at: now.toISOString() }).eq("phone", p.phone);
    const meta = { direction: "out", auto: true, wamid: id, mode: plan.mode };
    if ("request" in p.on) await svc.from("request_events").insert({ request_id: p.on.request, actor: null, kind: "whatsapp", body: p.text, meta });
    else await svc.from("order_events").insert({ order_id: p.on.order, kind: "whatsapp", body: p.text, meta });
    return { sent: true, id, mode: plan.mode };
  } catch (e) {
    await svc.from("integration_events").insert({ service: "whatsapp", direction: "out", kind: "send", ok: false, detail: { to: p.phone, message: String(e).slice(0, 500) } });
    return { sent: false };
  }
}
```

The template language: change `lang: "fr"` to the client's language once the call sites pass it. Add `lang: "fr" | "en"` to `p` and use it here; Task 6's callers have `c.lang`.

- [ ] **Step 5: Write the route**

```ts
// app/api/whatsapp/route.ts
import { after } from "next/server";
import { getBusiness } from "@/lib/businessFacts";
import { parseWebhook, verifySignature } from "@/lib/integrations/whatsapp";
import { supabaseService } from "@/lib/supabase/service";
import { trackUrl } from "@/lib/track/messages";
import { handleInbound } from "@/lib/whatsapp/inbound";
import { sendWhatsApp } from "@/lib/whatsapp/send";

export const dynamic = "force-dynamic";

/** Meta checks the address once, with the verify token chosen in its dashboard */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!token || u.searchParams.get("hub.mode") !== "subscribe" || u.searchParams.get("hub.verify_token") !== token) {
    return new Response("forbidden", { status: 403 });
  }
  return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
}

/** messages and delivery statuses; answered at once, handled after (Meta retries slow answers) */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifySignature(raw, req.headers.get("x-hub-signature-256"), process.env.WHATSAPP_APP_SECRET)) {
    return new Response("bad signature", { status: 401 });
  }
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }
  const { messages, statuses } = parseWebhook(body);
  after(async () => {
    const svc = supabaseService();
    const b = await getBusiness();
    for (const m of messages) {
      await handleInbound(m, {
        atelier: b.name,
        store: async (x) => {
          const { data, error } = await svc.rpc("whatsapp_inbound", { p_msg: x });
          if (error) throw new Error(error.message);
          return data as never;
        },
        claimConfirm: async (id) => ((await svc.rpc("automation_claim", { p_key: "auto_reply", p_subjects: [`wa:${id}`] })).data ?? []).length > 0,
        autoReplyOn: async () => !!(await svc.from("automations").select("enabled").eq("id", "auto_reply").maybeSingle()).data?.enabled,
        link: async (id) => {
          const { data } = await svc.from("client_links").select("token, expires_at").eq("request_id", id).maybeSingle();
          return data && (!data.expires_at || data.expires_at > new Date().toISOString()) ? trackUrl(data.token) : null;
        },
        send: async (phone, text, id) => (await sendWhatsApp({ phone, text, template: null, on: { request: id } })).sent,
      }).catch(async (e) => {
        await svc.from("integration_events").insert({ service: "whatsapp", direction: "in", kind: "error", ok: false, detail: { message: String(e).slice(0, 500) } });
      });
    }
    for (const s of statuses) {
      await svc.from("integration_events").update({ ok: s.status !== "failed", detail: { to: `+${s.to}`, status: s.status, ...(s.error ? { error: s.error } : {}) } })
        .eq("service", "whatsapp").eq("external_id", s.id);
    }
  });
  return new Response("ok", { status: 200 });
}
```

Note: `automation_done(p_key, p_subjects, true)` must follow a successful send, or the claim stays `ok = null`. In the route's `send`, after `sendWhatsApp` returns, call `svc.rpc("automation_done", { p_key: "auto_reply", p_subjects: [\`wa:${id}\`], p_ok: sent })`. This gives a failed send back for the next message.

- [ ] **Step 6: Run the unit tests, then typecheck**

Run: `npx vitest run lib/whatsapp && npx tsc --noEmit`
Expected: all pass; no type errors.

- [ ] **Step 7: Commit**

```bash
git add lib/whatsapp/inbound.ts lib/whatsapp/inbound.test.ts lib/whatsapp/send.ts app/api/whatsapp/route.ts
git commit -m "WhatsApp webhook: signed, stored once, free confirmation inside the window"
```

---

### Task 5: "Suivre sur WhatsApp" on the site

**Files:**
- Modify: `lib/requestCopy.ts` (fr and en: `waFollow`, `waFollowNote`)
- Modify: `components/ContactForm.tsx:42-50`, `components/studio/Studio.tsx:491-496`
- Modify: whichever server component renders these (pass `whatsapp: string | null`, the atelier's digits from `getBusiness()`); find with `grep -rn "<ContactForm\|<Studio" app components`.
- Test: `scripts/e2e/requests.mjs` (extend)

**Interfaces:**
- Consumes: Task 3, `siteMessage({ lang, number })`.
- Produces: `[data-wa-follow]` link on both "sent" screens.

- [ ] **Step 1: Copy**

In `lib/requestCopy.ts`, fr block:
```ts
  waFollow: "Suivre sur WhatsApp",
  waFollowNote: "Envoyez le message tout prêt : l'atelier vous répond sur WhatsApp, avec votre page de suivi.",
```
en block:
```ts
  waFollow: "Follow on WhatsApp",
  waFollowNote: "Send the ready-made message: the workshop answers you on WhatsApp, with your tracking page.",
```

- [ ] **Step 2: The button (both sent screens)**

In `ContactForm.tsx`, inside the `request-sent` div after the `<p className="lede">`:
```tsx
{whatsapp && state.number && (
  <>
    <a className="btn btn-wa" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(siteMessage({ lang, number: state.number }))}`}
       target="_blank" rel="noopener" data-wa-follow>{r.waFollow}</a>
    <p className="meta">{r.waFollowNote}</p>
  </>
)}
```
Do the same in `Studio.tsx` after `<p>{r.sent(req.state.number)}</p>`. Add the prop `whatsapp?: string | null` to both components and pass `b.whatsapp` from the page that renders them. If `.btn-wa` only exists in admin CSS, add it to `app/globals.css`: WhatsApp green `#1f7a4d` with white text, 4.5:1 contrast at least.

- [ ] **Step 3: e2e**

In `scripts/e2e/requests.mjs`, after the existing `contact: the request is sent` check, add:
```js
const wa = await b.ev(`document.querySelector('[data-wa-follow]')?.href ?? null`);
check(!!wa && wa.startsWith("https://wa.me/") && decodeURIComponent(wa).includes(`Ma demande ${num}`), `${tag} contact: "Suivre sur WhatsApp" carries the request number`);
```
`num` is whatever variable already holds the request number in that script; reuse its name.

- [ ] **Step 4: Build and run at both widths**

```bash
zsh /private/tmp/claude-501/-Users-Apple-Projects-interyamaison/ceac1488-697f-4c2f-a97f-bd209614eca7/scratchpad/rebuild.sh
for w h in 390 844 1440 900; do docker exec supabase_db_site psql -U postgres -qc "delete from public.rate_limits"; node scripts/e2e/requests.mjs http://localhost:3187 $w $h | grep -E "FAIL|ALL PASSED"; done
```
Expected: `ALL PASSED` twice.

- [ ] **Step 5: Commit**

```bash
git add lib/requestCopy.ts components/ContactForm.tsx components/studio/Studio.tsx scripts/e2e/requests.mjs app
git commit -m "Site: 'Suivre sur WhatsApp' after a request, with the number ready to send"
```

---

### Task 6: Outgoing messages use the free window first

**Files:**
- Modify: `lib/track/send.ts` (`sendStageEmail` becomes `sendStageUpdate`: WhatsApp if the window is open, else e-mail as today)
- Modify: `lib/automations/run.ts`, `lib/automations/db.ts` (follow-up and review request: free WhatsApp first, e-mail second; a client with neither stays in the home lists)
- Modify: callers of `sendStageEmail` (`grep -rn sendStageEmail app lib`)
- Test: `lib/automations/run.test.ts`

**Interfaces:**
- Consumes: Task 4, `sendWhatsApp`; Task 3, `TEMPLATES`.
- Produces:
  - `AutomationDb.whatsapp(p: { phone: string; text: string; template: { name: string; params: string[] } | null; on: { quote: string } | { order: string } }): Promise<boolean>`, where false means not sent;
  - the due rows gain `phone: string | null` (add `c.phone` to `quote_followup` and `review_request` in `automation_due` with a new `create or replace` in the Task 2 migration).

- [ ] **Step 1: Failing unit test**

Add to `lib/automations/run.test.ts`, inside `describe("runAutomations")`:
```ts
test("a client inside the free WhatsApp window gets WhatsApp, not e-mail; others keep e-mail", async () => {
  const due = DUE();
  due.quote_followup = [{ ...due.quote_followup[0], phone: "+212600000001" } as never, { ...due.quote_followup[1], phone: "+212600000002" } as never];
  const db = memoryDb(due), sender = fakeSender();
  const wa: string[] = [];
  db.whatsapp = async (p) => { if (p.phone === "+212600000002") { wa.push(p.phone); return true; } return false; };
  const r = await runAutomations(deps(db, sender));
  expect(wa).toEqual(["+212600000002"]);
  expect(r.quote_followup).toEqual({ due: 2, sent: 2, failed: 0 });
  expect(sender.sent.filter((m) => m.to === "sara@example.com")).toHaveLength(1);
});
```
In `memoryDb`, add a default `async whatsapp() { return false; }` so the old tests keep e-mail.

- [ ] **Step 2: Run it and see it fail**, with `npx vitest run lib/automations`.

- [ ] **Step 3: Implement**

In `run.ts`'s `toClients`:
- Mailable rows become `rows.filter((r) => r.email || r.phone)`.
- For each row, after `claim`, build the message, then try `await d.db.whatsapp({ phone: q.phone, text: m.text, template: …, on })` when `q.phone` is set.
- On `true`: `done(key, got, true, { whatsapp: true })`, tally `sent`, `continue`.
- On `false` with no `email`: `done(key, got, false)`, which gives the row back so it stays in the home lists. Not a failure: don't tally `failed`.
- Otherwise send the e-mail exactly as today.
- Template choice: `TEMPLATES.quote_followup(q.client, q.number)` or `TEMPLATES.review_request(r.client, r.number)`.

In `db.ts`, `whatsapp: async (p) => (await sendWhatsApp({ ...p, on: "quote" in p.on ? { request: <request id of quote> } : { order: p.on.order } })).sent`. Look up the quote's `request_id` the way `note()` already does.

In `lib/track/send.ts`, rename `sendStageEmail` to `sendStageUpdate`. Before the e-mail branch, load the client's `phone`. If a phone exists, call:
```ts
sendWhatsApp({ phone, text: msg.text, template: TEMPLATES.order_update(c.name, o.number, SUBJECT[stage]), on: { order: o.id } })
```
If it returns `sent: true`, stop there. Update every caller.

- [ ] **Step 4: Run all unit tests and the DB suite**

Run: `npx vitest run && npx vitest run -c vitest.db.config.ts`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add lib/automations lib/track app supabase/migrations/20261202000002_whatsapp.sql
git commit -m "Updates, follow-ups and review requests go free on WhatsApp when the client's window is open"
```

---

### Task 7: The request page: the conversation and a reply box

**Files:**
- Create: `app/admin/(app)/requests/whatsappActions.ts`
- Create: `app/admin/(app)/requests/[number]/WhatsAppReply.tsx`
- Modify: `app/admin/(app)/requests/[number]/page.tsx` (timeline shows `meta.direction === 'in'` as the client's words; the reply card)

**Interfaces:**
- Consumes: Task 4, `sendWhatsApp`; the `whatsapp_contacts` table, which the team can read.
- Produces: `replyOnWhatsApp(prev: FormState, f: FormData): Promise<FormState>`, with form fields `request` (uuid) and `text` (1–4000 characters); `[data-wa-reply]`, `[data-wa-reply-text]`, `[data-wa-reply-send]`, `[data-wa-window]`.

- [ ] **Step 1: The action**

```ts
// app/admin/(app)/requests/whatsappActions.ts
"use server";
import { revalidatePath } from "next/cache";
import { type FormState, requireTeam } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { sendWhatsApp } from "@/lib/whatsapp/send";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** staff types a reply; it goes through the API only while the client's free window is open */
export async function replyOnWhatsApp(_: FormState, f: FormData): Promise<FormState> {
  await requireTeam();
  const id = String(f.get("request") ?? ""), text = String(f.get("text") ?? "").trim();
  if (!UUID.test(id)) return { error: "Demande inconnue." };
  if (!text || text.length > 4000) return { error: "Le message est vide ou trop long." };
  const sb = await supabaseServer();
  const { data: r } = await sb.from("requests").select("id, number, clients(phone)").eq("id", id).maybeSingle();
  const phone = r?.clients?.phone;
  if (!r || !phone) return { error: "Ce client n'a pas de numéro." };
  const res = await sendWhatsApp({ phone, text, template: null, on: { request: r.id } });
  if (!res.sent) return { error: "Les 24 h sont passées : WhatsApp ne peut plus partir gratuitement. Utilisez le bouton WhatsApp ou l'e-mail." };
  revalidatePath(`/admin/requests/${r.number}`);
  return { ok: "Envoyé sur WhatsApp." };
}
```

- [ ] **Step 2: The reply card**

```tsx
// app/admin/(app)/requests/[number]/WhatsAppReply.tsx
"use client";
import { useActionState } from "react";
import type { FormState } from "@/lib/auth/session";
import { Alert } from "../../../Alert";
import { replyOnWhatsApp } from "../whatsappActions";

export function WhatsAppReply({ request, until }: { request: string; until: string }) {
  const [state, act, busy] = useActionState<FormState, FormData>(replyOnWhatsApp, {});
  const hours = Math.max(1, Math.round((new Date(until).getTime() - Date.now()) / 3_600_000));
  return (
    <section className="card stack" aria-labelledby="h-wa" data-wa-reply>
      <h2 id="h-wa">Répondre sur WhatsApp</h2>
      <p className="meta" data-wa-window={until}>Gratuit encore {hours} h : le client a écrit en dernier.</p>
      <form action={act} className="stack">
        <input type="hidden" name="request" value={request} />
        <label className="field"><span>Message</span><textarea name="text" rows={4} maxLength={4000} required data-wa-reply-text /></label>
        <div><button className="btn btn-wa" disabled={busy} data-wa-reply-send>{busy ? "Envoi…" : "Envoyer"}</button></div>
        {state.ok && <Alert kind="ok">{state.ok}</Alert>}
        {state.error && <Alert kind="bad">{state.error}</Alert>}
      </form>
    </section>
  );
}
```

- [ ] **Step 3: The page**

In `requests/[number]/page.tsx`:
1. Read `const { data: wc } = await sb.from("whatsapp_contacts").select("last_in_at").eq("phone", client.phone).maybeSingle();`.
2. Compute `const until = wc?.last_in_at && Date.parse(wc.last_in_at) + 86_400_000 > Date.now() ? new Date(Date.parse(wc.last_in_at) + 86_400_000).toISOString() : null;`.
3. Render `{until && whatsappSender() && <WhatsAppReply request={q.id} until={until} />}` above the existing reply bar. Import `whatsappSender` from `@/lib/integrations/whatsapp`; it's server-side, so evaluate it in the page.
4. In the timeline, for `e.kind === "whatsapp" && e.meta?.direction === "in"`, show the client's name and "a écrit sur WhatsApp" with the body. For `direction === "out" && e.meta?.auto`, show "WhatsApp automatique".

- [ ] **Step 4: Typecheck and commit**

```bash
npx tsc --noEmit
git add "app/admin/(app)/requests"
git commit -m "Request page: the WhatsApp conversation and a free reply box while the window is open"
```

---

### Task 8: End-to-end against a stand-in Meta, docs, PR

**Files:**
- Create: `scripts/e2e/whatsapp-fake.mjs`. It runs on port 3197:
  - `POST /v21.0/:phone/messages` with `Bearer wa_e2e` stores the body and answers `{ messages: [{ id: "wamid.out-N" }] }`;
  - `GET /sent` and `DELETE /sent`.
- Create: `scripts/e2e/whatsapp.mjs`
- Modify: `docs/admin-setup.md`, `docs/plans/2026-11-19-admin-phase-9-automations.md` (9c: "(built)")

- [ ] **Step 1: The fake** (copy the shape of `scripts/e2e/mail-fake.mjs`: `node:http`, same port check, same `GET`/`DELETE`).

- [ ] **Step 2: The e2e script**

It must, in order:
1. POST a signed webhook to `/api/whatsapp`, with the HMAC of the raw body under `WHATSAPP_APP_SECRET=e2e-app-secret-123456`, from the phone of a request made in the same run, with text `Bonjour ! Ma demande <number>`. Expect 200.
2. Expect the fake received one text containing `/suivi/`, to that phone.
3. POST the same body again. Expect 200, with no second message at the fake.
4. Expect a bad signature to give 401, and `GET /api/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1` to give 403.
5. Log in as staff, open the request page, and see the client's message in the history and `[data-wa-reply]`.
6. Type a reply and send it. Expect the fake to receive it, and the page to show it.
7. POST a message from an unknown number. Expect a new request with source WhatsApp in `/admin/requests`, and a generic reply with no `http` at the fake.
8. Check there's no sideways scroll on the request page.

- [ ] **Step 3: Build with the stand-in and run at both widths**

```bash
S=/private/tmp/claude-501/-Users-Apple-Projects-interyamaison/ceac1488-697f-4c2f-a97f-bd209614eca7/scratchpad
export WHATSAPP_TOKEN=wa_e2e WHATSAPP_PHONE_ID=123 WHATSAPP_APP_SECRET=e2e-app-secret-123456 WHATSAPP_VERIFY_TOKEN=e2e-verify WHATSAPP_API_URL=http://localhost:3197
nohup node scripts/e2e/whatsapp-fake.mjs > $S/wa.log 2>&1 & echo $! > $S/wa.pid
zsh $S/rebuild.sh
for w h in 390 844 1440 900; do docker exec supabase_db_site psql -U postgres -qc "delete from public.rate_limits"; node scripts/e2e/whatsapp.mjs http://localhost:3187 $w $h | grep -E "FAIL|ALL PASSED"; done
kill $(cat $S/wa.pid)
```
Expected: `ALL PASSED` twice. Then rebuild without the WhatsApp env and rerun `requests.mjs`, `quotes.mjs` and `automations.mjs` at both widths. All features must hide and the old one-tap flows must pass unchanged.

- [ ] **Step 4: Docs**

In `docs/admin-setup.md`, add the env line under "Vercel environment variables":
> WhatsApp (Meta Cloud API), when wanted:
> - `WHATSAPP_TOKEN`: a permanent system-user token.
> - `WHATSAPP_PHONE_ID`: the business phone number id.
> - `WHATSAPP_APP_SECRET`: the app's secret, which checks Meta's signature.
> - `WHATSAPP_VERIFY_TOKEN`: any random string, also typed in Meta's webhook settings.
>
> In Meta, set the webhook URL to `https://<site>/api/whatsapp` and subscribe to `messages`.

Then add a section:
> ## WhatsApp (phase 9c)
> - Free by default. The client writes first: the site's "Suivre sur WhatsApp" button gives them a message ready to send. For 24 hours after their last message, everything goes on WhatsApp by itself and costs nothing: the confirmation with their link, stage updates, the follow-up, the review request, and the team's replies typed on the request page.
> - After 24 hours: e-mail, or the one-tap WhatsApp button, as before.
> - Réglages, Automatisations, "Modèles WhatsApp payants" (off): turn it on only after Meta approved the templates `order_update`, `quote_followup` and `review_request` (category utility). Messages outside the 24 hours then go as templates, at a few cents each.
> - A number the atelier does not know becomes a request with source WhatsApp. The client's link is only ever sent to the phone on their card.

- [ ] **Step 5: Full checks, PR, migration approval**

```bash
npm run check && npm run check:secrets && npx vitest run -c vitest.db.config.ts
git push -u origin feat/admin-whatsapp
gh pr create --base main --title "Admin phase 9c: WhatsApp at zero running cost"
```
Wait for every check. **Ask the user before pushing the two migrations to production**, one approval for the pair, naming both files. Then `npx supabase db push --remote --dry-run` (expect exactly the two), then `--yes`, merge, and check live: `curl -s -o /dev/null -w '%{http_code}' https://interyamaison.vercel.app/api/whatsapp` must answer 403 while no keys are set.

---

## Self-review

- **Spec coverage:**
  - Client-initiated conversation: Task 5 (site button) and Task 2 (inbound and window).
  - Free automatic replies inside the window:
    - confirmation with link: Task 4;
    - quote follow-up, review request and stage updates: Task 6;
    - staff replies: Task 7.
  - Later updates by e-mail or one tap: Task 6 falls back; the existing buttons stay.
  - Paid templates optional and off: Task 2 (`wa_templates` false), Task 3 (`planSend`), Task 8 docs.
  - Off without keys: Task 1 (`whatsappSender()` null), Task 7 (card hidden), Task 8 (rerun without env).
  - Meta signature and messages stored once: Tasks 1 and 2, e2e in Task 8.
  - Replies in the request history: Tasks 2 and 7.
- **Placeholder scan:** where a step depends on code not read yet (`submit_request` keys, status values, the variable name in `requests.mjs`), the step says exactly what to check and what to change.
- **Type consistency:**
  - `WaInbound` is used by Task 1's `parseWebhook`, Task 2's `p_msg` and Task 4's `handleInbound`.
  - `planSend` returns `mode: "text" | "template" | "none"`, as `sendWhatsApp` uses it.
  - `sendWhatsApp(...).sent` is the boolean read by the route, the automations and the reply action.
  - `AutomationDb.whatsapp` returns a boolean.

## Changes while building

- The client's messages are their own event kind, `whatsapp_in` (added in the enum migration), not `whatsapp` with `meta.direction = 'in'`. The reply trigger (`mark_replied`), the dashboard's reply times and the home page's call-back checks all read `whatsapp/call/email` as "the atelier answered"; with the plan's shape, a client writing in would have marked their own request as answered.
- Automatic WhatsApp messages on a request are stored as `auto_reply` with `meta.channel = 'whatsapp'` (like the automatic confirmation e-mail), so they don't count as an answer either. A reply typed by the team passes `by` and is stored as `whatsapp` with that member as actor.
- Request statuses are `new, waiting, quoted, won, lost, spam`: a message joins the client's latest request unless it is `spam` or `lost`; a `won` one only within 90 days.
- `submit_request` returns a table (`id, number, spam, duplicate_of`), called with `select … from`; with no `ip_hash` it skips the rate limit.
- `sendWhatsApp` takes the client's `lang` (template language). The due rows get `phone` through an `automation_due` wrapper in the main migration.
- A client link exists only once a quote exists: before that, the confirmation has no link.
- The site button uses the site's own ink button, like its other WhatsApp links.
- The stand-in listens on `127.0.0.1`: use `WHATSAPP_API_URL=http://127.0.0.1:3197` (`localhost` can resolve to `::1`).
