# Admin phase 9d: phone alerts and the morning brief — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The team gets phone alerts through the admin's own Web Push: new requests and WhatsApp messages at once, the hourly digests, new reviews, and a morning brief at 8:00. Each person chooses their own alerts.

**Architecture:**
- `web-push` builds each encrypted, VAPID-signed request, and we send it with `fetch`, so the browser tests can point at a stand-in on this machine.
- Devices and choices live in two RLS tables. One service-only function lists who gets an alert.
- The hourly runner gains a `notify` hook next to its e-mails, plus a `morning_brief` job in the same once-only ledger.
- The admin gets a manifest, a service worker and a `/admin/notifications` page that every signed-in person can open.

**Tech Stack:**
- Next.js 16 (server actions, `after()`) and Supabase Postgres with RLS;
- `web-push` 3.6.x for payload encryption and VAPID headers;
- Vitest, and the repo's CDP browser tests.

**Spec:** `docs/specs/2026-11-20-admin-phase-9d-push-design.md`

## Global Constraints

- Keys only in Vercel (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, optional `VAPID_SUBJECT`): never in the repo, the database or the chat.
- Without keys: no sending, no errors, the notifications page says it isn't switched on, and the bell hint hides.
- Alerts never show a phone number or e-mail. At most a first name, a city and a request or order number. No message text.
- E-mail alerts stay as they are; push is added next to them.
- Morning brief: every day (Sunday included) from `wait` o'clock Oujda time (`Africa/Casablanca`), default 8, range 5–20, once per person per day. Nothing is sent when every count is zero. Demo clients are left out.
- Role defaults:
  - staff: `new_request`, `whatsapp_in`, `review_new`, `morning_brief`;
  - manager: all eight alerts.
- A failed push never blocks a request, a webhook or the hourly run, and never throws.
- UI copy in French, controls at least 44 px, no sideways scroll at 390 px.
- No Claude/AI attribution in commits. Ask before every production DB push.
- Browser tests at 390×844 and 1440×900, on port 3187, built outside the sandbox with `npm_config_cache=$TMPDIR/npm-cache`.

## Changes from the spec

- `VAPID_SUBJECT` is optional and falls back to `SITE_URL`, so the owner adds only two keys.
- New requests, WhatsApp messages and reviews push at once, with no ledger. Each of those code paths runs once per event already (a submit, a stored inbound message, a saved review), and `automation_sends.key` must name an `automations` row.
- The notifications page is `/admin/notifications`, not under Réglages, because Réglages is manager-only. It is reached from a bell in the top bar.

---

## File map

| File | Responsibility |
|---|---|
| `lib/integrations/push.ts` (+test) | VAPID sender over `fetch`, fake, stand-in URL guard, `pushSender()` |
| `supabase/migrations/20261203000001_push.sql` | tables, RLS, `push_subscribe`, `my_notify_prefs`, `push_recipients`, `push_result`, `morning_brief` job and due list |
| `tests/db/push.test.ts` | RLS, recipients, brief due once a day |
| `lib/push/alerts.ts` | the alert ids, French labels and groups, role defaults (shared by server and page) |
| `lib/push/messages.ts` (+test) | title/body/url for each alert and the brief |
| `lib/push/notify.ts` (+test) | send to recipients, clean dead devices, never throw |
| `lib/push/server.ts` | `notifyNow()` with the service client and this deployment's keys |
| `app/actions/request.ts`, `app/api/whatsapp/route.ts`, `app/suivi/[token]/actions.ts` | instant alerts |
| `lib/automations/run.ts`, `db.ts`, `messages.ts`, `labels.ts` (+run.test) | push next to digests, the brief |
| `app/admin-manifest.webmanifest/route.ts`, `public/admin-sw.js`, `public/admin-icon-*.png`, `scripts/make-admin-icons.mjs` | installable admin |
| `app/admin/(app)/notifications/{page.tsx,actions.ts,PushDevice.tsx,PrefsForm.tsx}` | the page |
| `app/admin/(app)/layout.tsx`, `app/admin/(app)/page.tsx`, `app/admin/admin.css` | bell, manifest link, home hint |
| `scripts/e2e/push-fake.mjs`, `scripts/e2e/push.mjs` | stand-in push service and browser test |

---

### Task 1: The push sender

**Files:**
- Create: `lib/integrations/push.ts`, `lib/integrations/push.test.ts`
- Modify: `lib/integrations/registry.ts`, `scripts/check-client-secrets.mjs`, `package.json`

**Interfaces:**
- Produces:
  - `type PushSub = { endpoint: string; p256dh: string; auth: string }`;
  - `type PushPayload = { title: string; body: string; url: string; tag?: string }`;
  - `type PushResult = "ok" | "gone" | "failed"`;
  - `interface PushSender { publicKey: string; send(s: PushSub, p: PushPayload): Promise<PushResult> }`;
  - `vapidSender(keys, fetchImpl?, local?)`, `fakePush(results?)`, `localPushApi(u)`, `pushSender(): PushSender | null`.

- [ ] **Step 1: Add the dependency**

Run: `npm_config_cache=$TMPDIR/npm-cache npm i web-push@3.6.7 && npm_config_cache=$TMPDIR/npm-cache npm i -D @types/web-push@3.6.4`
Expected: both appear in `package.json`.

- [ ] **Step 2: Write the failing test** `lib/integrations/push.test.ts`

```ts
import { createECDH, randomBytes } from "node:crypto";
import webpush from "web-push";
import { describe, expect, test, vi } from "vitest";
import { fakePush, localPushApi, pushSender, vapidSender } from "./push";

const keys = { ...webpush.generateVAPIDKeys(), subject: "mailto:atelier@example.com" };
const b64u = (b: Buffer) => b.toString("base64url");
const device = (endpoint: string) => {
  const e = createECDH("prime256v1"); e.generateKeys();
  return { endpoint, p256dh: b64u(e.getPublicKey()), auth: b64u(randomBytes(16)) };
};
const payload = { title: "Nouvelle demande D-2026-0001", body: "Salma, Oujda", url: "/admin/requests/D-2026-0001" };
const answer = (status: number) => vi.fn(async () => new Response(null, { status }));

describe("push sender", () => {
  test("posts an encrypted, signed message to the device's push service", async () => {
    const f = answer(201);
    const s = vapidSender(keys, f as never);
    expect(await s.send(device("https://fcm.googleapis.com/fcm/send/abc"), payload)).toBe("ok");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe("https://fcm.googleapis.com/fcm/send/abc");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toMatch(/^vapid t=.+, k=/);
    expect(init.headers["Content-Encoding"]).toBe("aes128gcm");
    expect(JSON.stringify(init.body)).not.toContain("Salma");
    expect(s.publicKey).toBe(keys.publicKey);
  });
  test("a device that is gone, a failure, a network error", async () => {
    expect(await vapidSender(keys, answer(410) as never).send(device("https://p.example/x"), payload)).toBe("gone");
    expect(await vapidSender(keys, answer(404) as never).send(device("https://p.example/x"), payload)).toBe("gone");
    expect(await vapidSender(keys, answer(500) as never).send(device("https://p.example/x"), payload)).toBe("failed");
    const boom = vi.fn(async () => { throw new Error("offline"); });
    expect(await vapidSender(keys, boom as never).send(device("https://p.example/x"), payload)).toBe("failed");
  });
  test("plain http only to the local stand-in", async () => {
    const f = answer(201);
    expect(await vapidSender(keys, f as never).send(device("http://evil.example/x"), payload)).toBe("failed");
    expect(f).not.toHaveBeenCalled();
    expect(await vapidSender(keys, f as never, "http://127.0.0.1:3196").send(device("http://127.0.0.1:3196/push/a"), payload)).toBe("ok");
    expect(localPushApi("http://127.0.0.1:3196")).toBe("http://127.0.0.1:3196");
    expect(localPushApi("http://example.com:80")).toBeUndefined();
  });
  test("the fake keeps what it sent and answers what it is told", async () => {
    const p = fakePush({ "https://p.example/dead": "gone" });
    expect(await p.send(device("https://p.example/live"), payload)).toBe("ok");
    expect(await p.send(device("https://p.example/dead"), payload)).toBe("gone");
    expect(p.sent.map((x) => x.endpoint)).toEqual(["https://p.example/live", "https://p.example/dead"]);
  });
  test("no keys, no sender", () => {
    vi.stubEnv("VAPID_PUBLIC_KEY", ""); vi.stubEnv("VAPID_PRIVATE_KEY", "");
    expect(pushSender()).toBeNull();
    vi.unstubAllEnvs();
  });
});
```

- [ ] **Step 3: Run it** — `npx vitest run lib/integrations/push.test.ts`. Expected: FAIL, module not found.

- [ ] **Step 4: Write** `lib/integrations/push.ts`

```ts
import webpush from "web-push";
import { SITE_URL } from "@/lib/site";

export type PushSub = { endpoint: string; p256dh: string; auth: string };
export type PushPayload = { title: string; body: string; url: string; tag?: string };
export type PushResult = "ok" | "gone" | "failed";
export interface PushSender { publicKey: string; send(s: PushSub, p: PushPayload): Promise<PushResult> }
type Keys = { publicKey: string; privateKey: string; subject: string };

/** a stand-in push service for the browser tests: only ever on this machine */
export const localPushApi = (u: string | undefined) => (u && /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/.test(u) ? u : undefined);

/** web-push encrypts and signs; we post it ourselves, so a stand-in can receive it and a timeout applies */
export function vapidSender(k: Keys, fetchImpl: typeof fetch = fetch, local?: string): PushSender {
  return {
    publicKey: k.publicKey,
    async send(s, p) {
      const safe = s.endpoint.startsWith("https://") || (!!local && s.endpoint.startsWith(`${local}/`));
      if (!safe) return "failed";
      try {
        const d = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(p), {
          vapidDetails: { subject: k.subject, publicKey: k.publicKey, privateKey: k.privateKey }, TTL: 24 * 3600, urgency: "high",
        });
        const r = await fetchImpl(d.endpoint, { method: d.method, headers: d.headers as Record<string, string>, body: d.body as BodyInit, signal: AbortSignal.timeout(10_000) });
        if (r.status === 404 || r.status === 410) return "gone";
        return r.ok ? "ok" : "failed";
      } catch {
        return "failed";
      }
    },
  };
}

export function fakePush(results: Record<string, PushResult> = {}): PushSender & { sent: (PushSub & { payload: PushPayload })[] } {
  const sent: (PushSub & { payload: PushPayload })[] = [];
  return { publicKey: "fake", sent, send: async (s, payload) => { sent.push({ ...s, payload }); return results[s.endpoint] ?? "ok"; } };
}

/** this deployment's sender, or null without keys (the features then hide) */
export function pushSender(): PushSender | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY, privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return vapidSender({ publicKey, privateKey, subject: process.env.VAPID_SUBJECT || SITE_URL }, fetch, localPushApi(process.env.PUSH_API_URL));
}
```

- [ ] **Step 5: Registry and secrets check**

In `lib/integrations/registry.ts`, after the `cron` line, add:
```ts
  { id: "push", label: "Notifications sur téléphone", envs: ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"], phase: 9 },
```
In `scripts/check-client-secrets.mjs`, add `"VAPID_PRIVATE_KEY"` to the secret names list, next to `"WHATSAPP_APP_SECRET"`. The public key is meant for browsers, so it is not a secret.

- [ ] **Step 6: Run** `npx vitest run lib/integrations` — Expected: PASS.
- [ ] **Step 7: Commit** — `git add -A lib/integrations scripts/check-client-secrets.mjs package.json package-lock.json && git commit -m "Push sender: VAPID-signed Web Push over fetch, fake and local stand-in"`

---

### Task 2: Database

**Files:**
- Create: `supabase/migrations/20261203000001_push.sql`, `tests/db/push.test.ts`
- Modify: `tests/db/automations.test.ts` (count 8 → 9), `lib/db/types.ts` (regenerated)

**Interfaces:**
- Produces, as RPCs:
  - `push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_label text) → uuid` (authenticated);
  - `my_notify_prefs() → jsonb` (authenticated, `{alert: boolean}` for all eight);
  - `push_recipients(p_alert text, p_user uuid default null) → table(id uuid, user_id uuid, endpoint text, p256dh text, auth text)` (service only);
  - `push_result(p_id uuid, p_result text) → void` (service only).
- Produces, as tables:
  - `push_subscriptions` (the caller can select and delete their own);
  - `notify_prefs` (the caller can select, insert and update their own; nullable booleans, where null means the role default).
- Produces, from `automation_due`: a `morning_brief` list of `{ subject, user, role, visits, deliveries, unanswered, late, owed_c, reviews }`. `owed_c` and `reviews` are null for staff.

- [ ] **Step 1: Write the failing DB test** `tests/db/push.test.ts`

```ts
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => { if (r.error) throw r.error; return r.data as NonNullable<T>; };
const ep = () => `https://push.example/${Math.random().toString(36).slice(2)}`;
const P256 = "B".padEnd(87, "A"), AUTH = "a".padEnd(22, "b");
let staff: TestUser, boss: TestUser;
let saved: { enabled: boolean; wait: number } | null = null;

beforeAll(async () => {
  staff = await makeUser("staff", "Vendeuse Push");
  boss = await makeUser("manager", "Gérant Push");
  saved = ok(await service().from("automations").select("enabled, wait").eq("id", "morning_brief").single());
});
afterAll(async () => { if (saved) await service().from("automations").update(saved).eq("id", "morning_brief"); });

describe("push", () => {
  test("each person subscribes, sees and removes only their own devices", async () => {
    const s = await signedIn(staff), m = await signedIn(boss);
    const e = ep();
    const id = ok(await s.rpc("push_subscribe", { p_endpoint: e, p_p256dh: P256, p_auth: AUTH, p_label: "iPhone" })) as string;
    expect(ok(await s.from("push_subscriptions").select("id")).map((x) => x.id)).toContain(id);
    expect(ok(await m.from("push_subscriptions").select("id")).map((x) => x.id)).not.toContain(id);
    expect((await anon().rpc("push_subscribe", { p_endpoint: ep(), p_p256dh: P256, p_auth: AUTH, p_label: "x" })).error).toBeTruthy();
    expect((await s.rpc("push_subscribe", { p_endpoint: "ftp://x", p_p256dh: P256, p_auth: AUTH, p_label: "x" })).error).toBeTruthy();
    // the same browser signed in by someone else moves to them
    const id2 = ok(await m.rpc("push_subscribe", { p_endpoint: e, p_p256dh: P256, p_auth: AUTH, p_label: "iPhone" })) as string;
    expect(ok(await s.from("push_subscriptions").select("id")).map((x) => x.id)).not.toContain(id);
    ok(await m.from("push_subscriptions").delete().eq("id", id2));
    expect(ok(await service().from("push_subscriptions").select("id").eq("id", id2))).toEqual([]);
    expect((await s.from("push_subscriptions").insert({ endpoint: ep(), p256dh: P256, auth: AUTH })).error).toBeTruthy();
  });

  test("choices default by role; each person changes their own", async () => {
    const s = await signedIn(staff), m = await signedIn(boss);
    expect(ok(await s.rpc("my_notify_prefs"))).toMatchObject({ new_request: true, whatsapp_in: true, review_new: true, morning_brief: true, unanswered: false, weekly_summary: false });
    expect(ok(await m.rpc("my_notify_prefs"))).toMatchObject({ unanswered: true, late_orders: true, balance_due: true, weekly_summary: true });
    ok(await s.from("notify_prefs").upsert({ user_id: staff.id, morning_brief: false, unanswered: true }).select("user_id"));
    expect(ok(await s.rpc("my_notify_prefs"))).toMatchObject({ morning_brief: false, unanswered: true, new_request: true });
    expect((await s.from("notify_prefs").upsert({ user_id: boss.id, new_request: false })).error).toBeTruthy();
    expect((await anon().from("notify_prefs").select("user_id")).data ?? []).toEqual([]);
  });

  test("recipients follow the choices; only the service can ask; results clean up", async () => {
    const s = await signedIn(staff), m = await signedIn(boss);
    const a = ok(await s.rpc("push_subscribe", { p_endpoint: ep(), p_p256dh: P256, p_auth: AUTH, p_label: "A" })) as string;
    const b = ok(await m.rpc("push_subscribe", { p_endpoint: ep(), p_p256dh: P256, p_auth: AUTH, p_label: "B" })) as string;
    const who = async (alert: string, user?: string) => (ok(await service().rpc("push_recipients", { p_alert: alert, ...(user ? { p_user: user } : {}) })) as { id: string }[]).map((x) => x.id);
    expect(await who("new_request")).toEqual(expect.arrayContaining([a, b]));
    expect(await who("weekly_summary")).toContain(b);
    expect(await who("weekly_summary")).not.toContain(a);
    expect(await who("new_request", boss.id)).not.toContain(a);
    expect((await service().rpc("push_recipients", { p_alert: "nope" })).error).toBeTruthy();
    expect((await m.rpc("push_recipients", { p_alert: "new_request" })).error).toBeTruthy();
    ok(await service().rpc("push_result", { p_id: a, p_result: "ok" }));
    expect(ok(await service().from("push_subscriptions").select("last_ok_at, fails").eq("id", a).single()).last_ok_at).toBeTruthy();
    for (let i = 0; i < 10; i++) ok(await service().rpc("push_result", { p_id: a, p_result: "failed" }));
    expect(ok(await service().from("push_subscriptions").select("id").eq("id", a))).toEqual([]);
    ok(await service().rpc("push_result", { p_id: b, p_result: "gone" }));
    expect(ok(await service().from("push_subscriptions").select("id").eq("id", b))).toEqual([]);
    // a deactivated person gets nothing
    const c = ok(await m.rpc("push_subscribe", { p_endpoint: ep(), p_p256dh: P256, p_auth: AUTH, p_label: "C" })) as string;
    ok(await service().from("profiles").update({ active: false }).eq("id", boss.id).select("id"));
    expect(await who("new_request")).not.toContain(c);
    ok(await service().from("profiles").update({ active: true }).eq("id", boss.id).select("id"));
  });

  test("the morning brief is due once a day per person from the hour", async () => {
    const due = async (iso: string) => (ok(await service().rpc("automation_due", { p_now: iso })) as { morning_brief: { subject: string; user: string; role: string; owed_c: number | null; reviews: number | null }[] }).morning_brief;
    ok(await service().from("automations").update({ enabled: true, wait: 8 }).eq("id", "morning_brief").select("id"));
    // 06:30 UTC is 07:30 in Oujda (UTC+1): too early
    expect(await due("2026-12-01T06:30:00Z")).toEqual([]);
    const at8 = await due("2026-12-01T07:10:00Z");
    const mine = at8.find((x) => x.user === staff.id)!;
    expect(mine).toMatchObject({ subject: `${staff.id}:2026-12-01`, role: "staff", owed_c: null, reviews: null });
    expect(at8.find((x) => x.user === boss.id)).toMatchObject({ role: "manager" });
    expect(typeof at8.find((x) => x.user === boss.id)!.owed_c).toBe("number");
    ok(await service().rpc("automation_claim", { p_key: "morning_brief", p_subjects: [mine.subject] }));
    expect((await due("2026-12-01T09:00:00Z")).map((x) => x.subject)).not.toContain(mine.subject);
    ok(await service().from("automations").update({ enabled: false }).eq("id", "morning_brief").select("id"));
    expect(await due("2026-12-01T09:00:00Z")).toEqual([]);
  });
});
```

- [ ] **Step 2: Run it** — `npx vitest run -c vitest.db.config.ts tests/db/push.test.ts`. Expected: FAIL (`push_subscribe` does not exist).

- [ ] **Step 3: Write the migration** `supabase/migrations/20261203000001_push.sql`

```sql
-- Phase 9d: phone alerts (Web Push) and the morning brief.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https?://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 40 and 200),
  auth text not null check (char_length(auth) between 10 and 100),
  label text not null default 'Appareil' check (char_length(label) between 1 and 60),
  created_at timestamptz not null default now(),
  last_ok_at timestamptz,
  fails smallint not null default 0
);
create index on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy push_own_read on public.push_subscriptions for select to authenticated
  using (user_id = auth.uid() and public.auth_role() is not null);
create policy push_own_delete on public.push_subscriptions for delete to authenticated
  using (user_id = auth.uid() and public.auth_role() is not null);
grant select, delete on public.push_subscriptions to authenticated;

-- one device, one owner: the same browser signed in by someone else moves to them
create function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_label text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if public.auth_role() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, label)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, coalesce(nullif(left(trim(p_label), 60), ''), 'Appareil'))
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.push_subscribe(text, text, text, text) from public, anon;
grant execute on function public.push_subscribe(text, text, text, text) to authenticated;

-- each person's choices; null = the default for their role
create table public.notify_prefs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  new_request boolean, whatsapp_in boolean, unanswered boolean, late_orders boolean,
  balance_due boolean, review_new boolean, weekly_summary boolean, morning_brief boolean,
  updated_at timestamptz not null default now()
);
alter table public.notify_prefs enable row level security;
create policy prefs_own on public.notify_prefs for all to authenticated
  using (user_id = auth.uid() and public.auth_role() is not null)
  with check (user_id = auth.uid() and public.auth_role() is not null);
grant select, insert, update on public.notify_prefs to authenticated;

create function public.notify_default(p_role public.app_role, p_alert text) returns boolean
language sql immutable set search_path = '' as $$
  select p_role = 'manager' or p_alert in ('new_request', 'whatsapp_in', 'review_new', 'morning_brief')
$$;

create function public.my_notify_prefs() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(a, coalesce((to_jsonb(n) ->> a)::boolean, public.notify_default(p.role, a)))
    from public.profiles p
    cross join unnest(array['new_request', 'whatsapp_in', 'unanswered', 'late_orders', 'balance_due',
                            'review_new', 'weekly_summary', 'morning_brief']) a
    left join public.notify_prefs n on n.user_id = p.id
   where p.id = auth.uid() and p.active
$$;
revoke execute on function public.my_notify_prefs() from public, anon;
grant execute on function public.my_notify_prefs() to authenticated;

-- who gets this alert (optionally one person's devices only). Service only: it reads every device.
create function public.push_recipients(p_alert text, p_user uuid default null)
returns table (id uuid, user_id uuid, endpoint text, p256dh text, auth text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_alert not in ('new_request', 'whatsapp_in', 'unanswered', 'late_orders', 'balance_due',
                     'review_new', 'weekly_summary', 'morning_brief') then
    raise exception 'bad_alert' using errcode = '22023';
  end if;
  return query
    select s.id, s.user_id, s.endpoint, s.p256dh, s.auth
      from public.push_subscriptions s
      join public.profiles p on p.id = s.user_id and p.active
      left join public.notify_prefs n on n.user_id = s.user_id
     where (p_user is null or s.user_id = p_user)
       and coalesce((to_jsonb(n) ->> p_alert)::boolean, public.notify_default(p.role, p_alert));
end $$;
revoke execute on function public.push_recipients(text, uuid) from public, anon, authenticated;
grant execute on function public.push_recipients(text, uuid) to service_role;

-- after each send: ok resets, gone deletes, 10 failures in a row delete
create function public.push_result(p_id uuid, p_result text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_result = 'ok' then
    update public.push_subscriptions set last_ok_at = now(), fails = 0 where id = p_id;
  elsif p_result = 'gone' then
    delete from public.push_subscriptions where id = p_id;
  elsif p_result = 'failed' then
    update public.push_subscriptions set fails = fails + 1 where id = p_id;
    delete from public.push_subscriptions where id = p_id and fails >= 10;
  else
    raise exception 'bad_result' using errcode = '22023';
  end if;
end $$;
revoke execute on function public.push_result(uuid, text) from public, anon, authenticated;
grant execute on function public.push_result(uuid, text) to service_role;

-- the morning brief: a job with its switch and hour
alter table public.automations drop constraint automations_id_check;
alter table public.automations add constraint automations_id_check
  check (id in ('auto_reply', 'unanswered', 'quote_followup', 'late_orders', 'balance_due', 'weekly_summary',
                'review_request', 'wa_templates', 'morning_brief'));
alter table public.automations drop constraint automations_check;
alter table public.automations add constraint automations_check check (case id
  when 'unanswered' then wait between 1 and 168
  when 'quote_followup' then wait between 1 and 60
  when 'balance_due' then wait between 1 and 60
  when 'review_request' then wait between 1 and 60
  when 'late_orders' then wait between 5 and 20
  when 'weekly_summary' then wait between 5 and 20
  when 'morning_brief' then wait between 5 and 20
  else wait = 0 end);
insert into public.automations (id, enabled, wait) values ('morning_brief', true, 8);

alter function public.automation_due(timestamptz) rename to automation_due_9c;
revoke execute on function public.automation_due_9c(timestamptz) from public, anon, authenticated;
create function public.automation_due(p_now timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  tz constant text := 'Africa/Casablanca';
  local timestamp := p_now at time zone tz;
  today date := local::date;
  r jsonb := public.automation_due_9c(p_now);
  on_ boolean; w int;
  c_visits int; c_deliv int; c_unans int; c_late int; c_owed bigint; c_reviews int;
begin
  select enabled, wait into on_, w from public.automations where id = 'morning_brief';
  if not on_ or extract(hour from local) < w then
    return r || jsonb_build_object('morning_brief', '[]'::jsonb);
  end if;
  select count(*) into c_visits from public.appointments a join public.clients c on c.id = a.client_id
   where a.status = 'planned' and (a.starts_at at time zone tz)::date = today and not c.demo;
  select count(*) into c_deliv from public.deliveries d join public.orders o on o.id = d.order_id join public.clients c on c.id = o.client_id
   where d.status in ('planned', 'out') and d.planned_on = today and not c.demo;
  select count(*) into c_unans from public.requests q join public.clients c on c.id = q.client_id
   where q.status = 'new' and q.first_reply_at is null and q.duplicate_of is null and not c.demo;
  select count(*) into c_late from public.orders o join public.clients c on c.id = o.client_id
   where o.due_on < today and not c.demo
     and o.status in ('confirmed', 'in_production', 'ready', 'out_for_delivery', 'on_hold');
  select coalesce(sum(o.agreed_c - m.paid_c - m.held_c), 0) into c_owed
    from public.orders o join public.clients c on c.id = o.client_id cross join lateral public.order_money(o.id) m
   where o.status in ('delivered', 'done') and not c.demo and o.agreed_c - m.paid_c - m.held_c > 0;
  select count(*) into c_reviews from public.reviews v join public.orders o on o.id = v.order_id join public.clients c on c.id = o.client_id
   where v.status = 'new' and not c.demo;
  return r || jsonb_build_object('morning_brief', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'subject', p.id::text || ':' || today::text, 'user', p.id, 'role', p.role,
             'visits', c_visits, 'deliveries', c_deliv, 'unanswered', c_unans, 'late', c_late,
             'owed_c', case when p.role = 'manager' then c_owed end,
             'reviews', case when p.role = 'manager' then c_reviews end) order by p.created_at), '[]'::jsonb)
      from public.profiles p
     where p.active
       and not exists (select 1 from public.automation_sends s
                        where s.key = 'morning_brief' and s.subject = p.id::text || ':' || today::text)));
end $$;
revoke execute on function public.automation_due(timestamptz) from public, anon, authenticated;
grant execute on function public.automation_due(timestamptz) to service_role;
```

Note: `purge_demo` needs no change. The brief only counts demo clients out; it stores nothing about them.

- [ ] **Step 4: Apply locally and regenerate types**

```bash
npx supabase migration up --local
npx supabase gen types typescript --local > lib/db/types.ts
```
Expected: no error. `lib/db/types.ts` now has `push_subscriptions`, `notify_prefs`, `push_subscribe`, `push_recipients`, `push_result` and `my_notify_prefs`.

- [ ] **Step 5: Bump the count.** In `tests/db/automations.test.ts`, change the automation row count from 8 to 9.

- [ ] **Step 6: Run** `npx vitest run -c vitest.db.config.ts` — Expected: all pass, including `push.test.ts`.
- [ ] **Step 7: Commit** — `git add supabase/migrations/20261203000001_push.sql tests/db lib/db/types.ts && git commit -m "Push: devices, choices by role, who gets what, the morning brief's due list"`

---

### Task 3: Alerts, messages and the notifier

**Files:**
- Create: `lib/push/alerts.ts`, `lib/push/messages.ts`, `lib/push/messages.test.ts`, `lib/push/notify.ts`, `lib/push/notify.test.ts`, `lib/push/server.ts`

**Interfaces:**
- Consumes: `PushSender`, `PushPayload`, `PushResult` (Task 1); `push_recipients` and `push_result` (Task 2).
- Produces:
  - `ALERTS` and `type Alert` (`lib/push/alerts.ts`);
  - `type Brief`;
  - message builders: `newRequestPush`, `whatsappPush`, `reviewPush`, `unansweredPush`, `latePush`, `balancePush`, `weeklyPush`, `briefPush(b): PushPayload | null`;
  - `notify(alert, payload, d, user?)` returning `{ sent, gone, failed }`;
  - `notifyNow(alert, payload, user?)` and `testNow(user)` (server, never throw).

- [ ] **Step 1: Write** `lib/push/alerts.ts` (shared constants; no test of its own)

```ts
export const ALERTS = {
  new_request: { label: "Nouvelle demande", group: "Demandes" },
  whatsapp_in: { label: "Message WhatsApp d'un client", group: "Demandes" },
  unanswered: { label: "Demande sans réponse", group: "Demandes" },
  review_new: { label: "Nouvel avis client", group: "Commandes" },
  late_orders: { label: "Commandes en retard", group: "Commandes" },
  balance_due: { label: "Solde à encaisser", group: "Commandes" },
  morning_brief: { label: "Le point du matin", group: "Résumés" },
  weekly_summary: { label: "Résumé de la semaine", group: "Résumés" },
} as const;
export type Alert = keyof typeof ALERTS;
export const isAlert = (x: unknown): x is Alert => typeof x === "string" && Object.hasOwn(ALERTS, x);
```

- [ ] **Step 2: Write the failing tests** `lib/push/messages.test.ts`

```ts
import { describe, expect, test } from "vitest";
import { balancePush, briefPush, latePush, newRequestPush, reviewPush, unansweredPush, weeklyPush, whatsappPush } from "./messages";

const zero = { subject: "u:2026-12-01", user: "u", role: "staff" as const, visits: 0, deliveries: 0, unanswered: 0, late: 0, owed_c: null, reviews: null };

describe("push messages", () => {
  test("a new request: number, first name, city; no phone or e-mail", () => {
    const p = newRequestPush({ number: "D-2026-0142", name: "Salma Bennani", city: "Oujda" });
    expect(p).toEqual({ title: "Nouvelle demande D-2026-0142", body: "Salma, Oujda", url: "/admin/requests/D-2026-0142", tag: "D-2026-0142" });
    expect(newRequestPush({ number: "D-1", name: "  Karim  ", city: null }).body).toBe("Karim");
  });
  test("WhatsApp, review, digests", () => {
    expect(whatsappPush({ number: "D-2026-0007", client: "Leila Bennani" })).toMatchObject({ title: "WhatsApp · Leila", body: "Nouveau message sur la demande D-2026-0007", url: "/admin/requests/D-2026-0007" });
    expect(reviewPush({ order: "C-2026-0003", stars: 4 })).toMatchObject({ title: "Nouvel avis ★★★★☆", body: "Commande C-2026-0003", url: "/admin/reviews" });
    expect(unansweredPush(1, 24).body).toBe("1 demande attend une réponse depuis plus de 24 h");
    expect(unansweredPush(3, 24).body).toBe("3 demandes attendent une réponse depuis plus de 24 h");
    expect(latePush(2).url).toBe("/admin/production");
    expect(balancePush(1).body).toBe("1 commande livrée n'est pas payée en entier");
    expect(weeklyPush().url).toBe("/admin/dashboard");
  });
  test("the brief: only what is waiting; nothing when all is zero", () => {
    expect(briefPush(zero)).toBeNull();
    expect(briefPush({ ...zero, visits: 2, deliveries: 1, unanswered: 3 })).toEqual({
      title: "Aujourd'hui", body: "2 visites, 1 livraison, 3 demandes sans réponse", url: "/admin", tag: "brief",
    });
    expect(briefPush({ ...zero, role: "manager", late: 1, owed_c: 1_250_000, reviews: 1 })!.body)
      .toBe("1 commande en retard, 12 500 DH à encaisser, 1 avis à lire");
    expect(briefPush({ ...zero, role: "manager", owed_c: 0, reviews: 0 })).toBeNull();
  });
});
```

- [ ] **Step 3: Write** `lib/push/messages.ts`

```ts
import type { PushPayload } from "@/lib/integrations/push";

export type Brief = { subject: string; user: string; role: "manager" | "staff"; visits: number; deliveries: number; unanswered: number; late: number; owed_c: number | null; reviews: number | null };

const first = (name: string) => name.trim().split(/\s+/)[0] ?? "";
const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
const dh = (c: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Math.round(c / 100)).replace(/ | /g, " ")} DH`;

export const newRequestPush = (r: { number: string; name: string; city: string | null }): PushPayload =>
  ({ title: `Nouvelle demande ${r.number}`, body: [first(r.name), r.city].filter(Boolean).join(", "), url: `/admin/requests/${r.number}`, tag: r.number });
export const whatsappPush = (r: { number: string; client: string }): PushPayload =>
  ({ title: `WhatsApp · ${first(r.client)}`, body: `Nouveau message sur la demande ${r.number}`, url: `/admin/requests/${r.number}`, tag: `wa-${r.number}` });
export const reviewPush = (r: { order: string; stars: number }): PushPayload =>
  ({ title: `Nouvel avis ${"★".repeat(r.stars)}${"☆".repeat(5 - r.stars)}`, body: `Commande ${r.order}`, url: "/admin/reviews", tag: `avis-${r.order}` });
export const unansweredPush = (k: number, hours: number): PushPayload =>
  ({ title: "Demandes sans réponse", body: `${n(k, "demande attend", "demandes attendent")} une réponse depuis plus de ${hours} h`, url: "/admin/requests", tag: "unanswered" });
export const latePush = (k: number): PushPayload =>
  ({ title: "Commandes en retard", body: `${n(k, "commande a", "commandes ont")} dépassé leur date`, url: "/admin/production", tag: "late" });
export const balancePush = (k: number): PushPayload =>
  ({ title: "Solde à encaisser", body: `${n(k, "commande livrée n'est", "commandes livrées ne sont")} pas payée${k === 1 ? "" : "s"} en entier`, url: "/admin/orders", tag: "balance" });
export const weeklyPush = (): PushPayload =>
  ({ title: "Résumé de la semaine", body: "Les chiffres de la semaine passée sont prêts", url: "/admin/dashboard", tag: "weekly" });

/** the morning brief: only the counts that are not zero; null when nothing waits */
export function briefPush(b: Brief): PushPayload | null {
  const parts = [
    b.visits && n(b.visits, "visite", "visites"),
    b.deliveries && n(b.deliveries, "livraison", "livraisons"),
    b.unanswered && n(b.unanswered, "demande sans réponse", "demandes sans réponse"),
    b.late && n(b.late, "commande en retard", "commandes en retard"),
    b.owed_c && `${dh(b.owed_c)} à encaisser`,
    b.reviews && n(b.reviews, "avis à lire", "avis à lire"),
  ].filter(Boolean) as string[];
  return parts.length ? { title: "Aujourd'hui", body: parts.join(", "), url: "/admin", tag: "brief" } : null;
}
```

Note: `balancePush(1)` gives "1 commande livrée n'est pas payée en entier", and `balancePush(2)` gives "2 commandes livrées ne sont pas payées en entier".

- [ ] **Step 4: Write the failing test** `lib/push/notify.test.ts`

```ts
import { describe, expect, test, vi } from "vitest";
import { fakePush } from "@/lib/integrations/push";
import { notify } from "./notify";

const sub = (endpoint: string, id = endpoint) => ({ id, user_id: "u", endpoint, p256dh: "k", auth: "a" });
const p = { title: "t", body: "b", url: "/admin" };

describe("notify", () => {
  test("sends to each recipient and reports each result", async () => {
    const push = fakePush({ "https://x/dead": "gone", "https://x/bad": "failed" });
    const result = vi.fn(async () => {}), log = vi.fn(async () => {});
    const db = { recipients: vi.fn(async () => [sub("https://x/a"), sub("https://x/dead"), sub("https://x/bad")]), result, log };
    expect(await notify("new_request", p, { push, db }, "u1")).toEqual({ sent: 1, gone: 1, failed: 1 });
    expect(db.recipients).toHaveBeenCalledWith("new_request", "u1");
    expect(result.mock.calls).toEqual([["https://x/a", "ok"], ["https://x/dead", "gone"], ["https://x/bad", "failed"]]);
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ kind: "new_request", ok: false, detail: { sent: "1", gone: "1", failed: "1" } }));
  });
  test("no keys, no recipients, or a broken database: nothing thrown", async () => {
    const db = { recipients: vi.fn(async () => { throw new Error("down"); }), result: vi.fn(), log: vi.fn(async () => {}) };
    expect(await notify("new_request", p, { push: null, db })).toEqual({ sent: 0, gone: 0, failed: 0 });
    expect(await notify("new_request", p, { push: fakePush(), db })).toEqual({ sent: 0, gone: 0, failed: 0 });
    const none = { recipients: vi.fn(async () => []), result: vi.fn(), log: vi.fn(async () => {}) };
    expect(await notify("new_request", p, { push: fakePush(), db: none })).toEqual({ sent: 0, gone: 0, failed: 0 });
    expect(none.log).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 5: Write** `lib/push/notify.ts` and `lib/push/server.ts`

```ts
// lib/push/notify.ts
import type { PushPayload, PushResult, PushSender } from "@/lib/integrations/push";
import type { Alert } from "./alerts";

export type Recipient = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };
export interface NotifyDb {
  recipients(alert: Alert, user?: string): Promise<Recipient[]>;
  result(id: string, r: PushResult): Promise<void>;
  log(row: { kind: string; ok: boolean; detail: Record<string, string> }): Promise<void>;
}
export type Tally = { sent: number; gone: number; failed: number };

/** one alert to everyone who wants it (or one person's devices); never throws */
export async function notify(alert: Alert, payload: PushPayload, d: { push: PushSender | null; db: NotifyDb }, user?: string): Promise<Tally> {
  const t: Tally = { sent: 0, gone: 0, failed: 0 };
  if (!d.push) return t;
  const push = d.push;
  try {
    const subs = await d.db.recipients(alert, user);
    if (!subs.length) return t;
    await Promise.all(subs.map(async (s) => {
      const r = await push.send(s, payload);
      t[r === "ok" ? "sent" : r]++;
      await d.db.result(s.id, r).catch(() => {});
    }));
    await d.db.log({ kind: alert, ok: t.failed === 0 && t.gone === 0, detail: { sent: String(t.sent), gone: String(t.gone), failed: String(t.failed) } }).catch(() => {});
  } catch {
    /* a broken database never blocks what triggered the alert */
  }
  return t;
}
```

```ts
// lib/push/server.ts
import "server-only";
import { type PushPayload, pushSender } from "@/lib/integrations/push";
import { supabaseService } from "@/lib/supabase/service";
import type { Alert } from "./alerts";
import { type NotifyDb, type Tally, notify } from "./notify";

export function pushDb(): NotifyDb {
  const svc = supabaseService();
  return {
    async recipients(alert, user) {
      const { data, error } = await svc.rpc("push_recipients", { p_alert: alert, ...(user ? { p_user: user } : {}) });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
    async result(id, r) { await svc.rpc("push_result", { p_id: id, p_result: r }); },
    async log(row) { await svc.from("integration_events").insert({ service: "push", direction: "out", ...row }); },
  };
}

/** with this deployment's keys; nothing happens without them */
export const notifyNow = (alert: Alert, payload: PushPayload, user?: string): Promise<Tally> =>
  notify(alert, payload, { push: pushSender(), db: pushDb() }, user);

/** "Envoyer un test": to all of one person's devices, whatever alerts they chose */
export async function testNow(user: string): Promise<Tally> {
  const svc = supabaseService();
  const db: NotifyDb = { ...pushDb(), recipients: async () => (await svc.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").eq("user_id", user)).data ?? [] };
  return notify("new_request", { title: "Interya", body: "Les notifications marchent sur cet appareil.", url: "/admin/notifications", tag: "test" }, { push: pushSender(), db });
}
```

- [ ] **Step 6: Run** `npx vitest run lib/push` — Expected: PASS.
- [ ] **Step 7: Commit** — `git add lib/push && git commit -m "Push alerts: wording without contact details, a notifier that never blocks"`

---

### Task 4: Instant alerts

**Files:**
- Modify: `app/actions/request.ts`, `app/api/whatsapp/route.ts`, `app/suivi/[token]/actions.ts`

**Interfaces:**
- Consumes: `notifyNow`, plus `newRequestPush`, `whatsappPush` and `reviewPush` (Task 3).

- [ ] **Step 1: New requests.** In `app/actions/request.ts`, inside the existing `after(async () => { ... })`, after `await notifyNewRequest(...)`, add:

```ts
    if (!saved.spam) await notifyNow("new_request", newRequestPush({ number: saved.number, name: v.name, city: v.city }));
```
and imports:
```ts
import { newRequestPush } from "@/lib/push/messages";
import { notifyNow } from "@/lib/push/server";
```

- [ ] **Step 2: WhatsApp messages.** In `app/api/whatsapp/route.ts`, change the `store` dependency so a newly stored message alerts the team:

```ts
        store: async (x) => {
          const { data, error } = await svc.rpc("whatsapp_inbound", { p_msg: x });
          if (error) throw new Error(error.message);
          const r = data as unknown as StoreResult;
          if (!r.duplicate) await notifyNow("whatsapp_in", whatsappPush({ number: r.number, client: r.client }));
          return r as never;
        },
```
and imports:
```ts
import type { StoreResult } from "@/lib/whatsapp/inbound";
import { whatsappPush } from "@/lib/push/messages";
import { notifyNow } from "@/lib/push/server";
```

- [ ] **Step 3: Reviews.** In `app/suivi/[token]/actions.ts`, replace `after(() => sendReviewNotice({ order, stars, text: text.trim() }));` with:

```ts
  after(async () => {
    await sendReviewNotice({ order, stars, text: text.trim() });
    await notifyNow("review_new", reviewPush({ order, stars }));
  });
```
and add the two imports, as above.

- [ ] **Step 4: Check** — `npm run check`. Expected: no type or lint errors. `npx vitest run`: all pass.
- [ ] **Step 5: Commit** — `git add app/actions/request.ts app/api/whatsapp/route.ts "app/suivi/[token]/actions.ts" && git commit -m "Phone alerts at once: new requests, client WhatsApp messages, new reviews"`

---

### Task 5: Hourly alerts and the morning brief

**Files:**
- Modify: `lib/automations/run.ts`, `lib/automations/messages.ts`, `lib/automations/db.ts`, `lib/automations/labels.ts`, `lib/automations/run.test.ts`, `scripts/e2e/automations.mjs`

**Interfaces:**
- Consumes: `Brief`, `briefPush`, `unansweredPush`, `latePush`, `balancePush`, `weeklyPush` (Task 3); `notifyNow` (Task 3).
- Produces:
  - `Deps.notify?: ((alert: Alert, p: PushPayload, user?: string) => Promise<{ sent: number }>) | null`;
  - `KEYS` gains `"morning_brief"`;
  - `Due.morning_brief: Brief[]`.

- [ ] **Step 1: Write the failing tests.** Append to `lib/automations/run.test.ts`, reusing its `memoryDb` and fake e-mail sender helpers. Read the file's top first; the helper names below are the ones it defines, so adapt to them.

```ts
  test("the digests also go to phones; with no e-mail the phones alone still get them", async () => {
    const calls: [string, string, string | undefined][] = [];
    const notify = async (a: string, p: { title: string }, u?: string) => { calls.push([a, p.title, u]); return { sent: 1 }; };
    const db = memoryDb({ unanswered: [unanswered("r1")] });
    const r = await runAutomations({ ...deps(db), sender: null, notify });
    expect(r.unanswered).toEqual({ due: 1, sent: 1, failed: 0 });
    expect(calls).toEqual([["unanswered", "Demandes sans réponse", undefined]]);
    expect(await runAutomations({ ...deps(db), sender: null, notify: null })).toEqual({ off: true });
  });

  test("the morning brief: one per person per day, nothing when nothing waits", async () => {
    const calls: [string, string, string | undefined][] = [];
    const notify = async (a: string, p: { body: string }, u?: string) => { calls.push([a, p.body, u]); return { sent: 1 }; };
    const b = { role: "staff" as const, visits: 1, deliveries: 0, unanswered: 0, late: 0, owed_c: null, reviews: null };
    const db = memoryDb({ morning_brief: [{ ...b, subject: "u1:d", user: "u1" }, { ...b, visits: 0, subject: "u2:d", user: "u2" }] });
    const r = await runAutomations({ ...deps(db), notify });
    expect(calls).toEqual([["morning_brief", "1 visite", "u1"]]);
    expect(r.morning_brief).toEqual({ due: 2, sent: 1, failed: 0 });
    expect(db.ledger.get("morning_brief:u2:d")).toBe(true); // claimed and closed, not retried every hour
    calls.length = 0;
    await runAutomations({ ...deps(db), notify });
    expect(calls).toEqual([]);
  });
```

If `memoryDb` has no `ledger` map, add one that records `done(key, subjects, ok)` as `ledger.set(\`${key}:${s}\`, ok)`. Then make `claim` refuse subjects already in it, so the second run claims nothing.

- [ ] **Step 2: Run** `npx vitest run lib/automations` — Expected: FAIL (no `notify` in `Deps`, no `morning_brief`).

- [ ] **Step 3: Types.** In `lib/automations/messages.ts`:

```ts
import type { Brief } from "@/lib/push/messages";
// Due gains:
//   morning_brief?: Brief[];
```

- [ ] **Step 4: The runner.** In `lib/automations/run.ts`:

  1. Add `"morning_brief"` to the end of `KEYS`.
  2. Import `PushPayload` from `@/lib/integrations/push`; import `Alert` from `@/lib/push/alerts`; import `balancePush`, `briefPush`, `latePush`, `unansweredPush` and `weeklyPush` from `@/lib/push/messages`.
  3. `Deps` gains `notify?: ((alert: Alert, p: PushPayload, user?: string) => Promise<{ sent: number }>) | null`.
  4. The first line becomes `if (!d.sender && !d.notify) return { off: true };`, and `const sender = d.sender;` stays (it may be null now).
  5. Replace `digest` with:

```ts
  /** one digest to the atelier (e-mail and phones) for the rows this run could claim */
  async function digest<T>(key: Key & Alert, rows: T[], subjectOf: (r: T) => string, mail: (rows: T[]) => Mail, push: (rows: T[]) => PushPayload, claimAs?: string) {
    const t = tally(key, rows.length);
    if (!rows.length) return;
    const wanted = claimAs ? [claimAs] : rows.map(subjectOf);
    const got = await d.db.claim(key, wanted).catch(() => [] as string[]);
    if (!got.length) return;
    const mine = claimAs ? rows : rows.filter((r) => got.includes(subjectOf(r)));
    let ok = false, id: string | undefined;
    if (sender) {
      try {
        const m = mail(mine);
        ({ id } = await sender.send({ to: d.atelier.email, subject: m.subject, text: m.text, html: textToHtml(m.text) }));
        ok = true;
        await d.db.log({ kind: key, ok: true, external_id: id, detail: { count: String(mine.length) } }).catch(() => {});
      } catch (e) {
        await d.db.log({ kind: key, ok: false, detail: { message: String(e).slice(0, 500) } }).catch(() => {});
      }
    }
    if (d.notify && ((await d.notify(key, push(mine)).catch(() => ({ sent: 0 }))).sent > 0)) ok = true;
    await d.db.done(key, got, ok, ok ? { ...(id ? { email_id: id } : {}), count: mine.length } : undefined).catch(() => {});
    if (ok) t.sent = mine.length; else t.failed = mine.length;
  }
```

  6. Update the four calls:

```ts
  await digest("unanswered", due.unanswered, (r) => r.subject, (rows) => unansweredAlert(rows, d.admin, hours), (rows) => unansweredPush(rows.length, hours));
  await digest("late_orders", due.late_orders, (r) => r.number, (rows) => lateAlert(rows, d.admin), (rows) => latePush(rows.length), due.late_subject);
  await digest("balance_due", due.balance_due, (r) => r.subject, (rows) => balanceAlert(rows, d.admin), (rows) => balancePush(rows.length));
  await digest("weekly_summary", w ? [w] : [], (r) => r.subject, ([x]) => weeklySummary(x, d.admin), () => weeklyPush());
```

  7. Change `toClients` to use `sender!`, and run both `toClients` calls only `if (sender) { ... }`. Clients get e-mail and WhatsApp, never push.
  8. Before `return report;`, add the brief:

```ts
  if (d.notify) {
    const rows = due.morning_brief ?? [];
    const t = tally("morning_brief", rows.length);
    for (const b of rows) {
      const got = await d.db.claim("morning_brief", [b.subject]).catch(() => [] as string[]);
      if (!got.length) continue;
      const p = briefPush(b);
      const r = p ? await d.notify("morning_brief", p, b.user).catch(() => ({ sent: 0 })) : { sent: 0 };
      // once a day whatever happened: a phone that is off is not asked again every hour
      await d.db.done("morning_brief", got, true, { sent: r.sent, empty: !p }).catch(() => {});
      if (p) t.sent++;
    }
  }
```

- [ ] **Step 5: Wire it.** In `lib/automations/db.ts`, change `runNow`:

```ts
import { pushSender } from "@/lib/integrations/push";
import { notifyNow } from "@/lib/push/server";
// ...
  return runAutomations({ db: automationDb(), sender: emailSender(), notify: pushSender() ? notifyNow : null, now, atelier: { name: b.name, email: b.email }, admin: SITE_URL, track: trackUrl });
```

In `lib/automations/labels.ts`, add after `weekly_summary`:

```ts
  morning_brief: { title: "Le point du matin", text: "Chaque matin, sur le téléphone de chacun : visites et livraisons du jour, demandes sans réponse, commandes en retard (et, pour le gérant, ce qui reste à encaisser et les avis à lire). Rien n'est envoyé un jour sans rien à signaler. Chacun l'active ou non dans ses notifications.", unit: { label: "À partir de", suffix: "h", min: 5, max: 20 } },
```

In `scripts/e2e/automations.mjs`, line 99: `length === 9` and `` `${tag} settings: nine automations (morning brief included)` ``.

- [ ] **Step 6: Run** `npx vitest run && npm run check` — Expected: all pass.
- [ ] **Step 7: Commit** — `git add lib/automations scripts/e2e/automations.mjs && git commit -m "Hourly alerts on phones too, and the morning brief once a day per person"`

---

### Task 6: The installable admin and the notifications page

**Files:**
- Create:
  - `scripts/make-admin-icons.mjs`, `public/admin-icon-192.png`, `public/admin-icon-512.png`, `public/admin-icon-maskable.png`;
  - `app/admin-manifest.webmanifest/route.ts`, `public/admin-sw.js`;
  - `app/admin/(app)/notifications/page.tsx`, `actions.ts`, `PushDevice.tsx`, `PrefsForm.tsx`.
- Modify: `app/admin/(app)/layout.tsx`, `app/admin/(app)/page.tsx`, `app/admin/admin.css`

**Interfaces:**
- Consumes: `push_subscribe`, `my_notify_prefs`, `notify_prefs` (Task 2); `ALERTS` and `isAlert` (Task 3); `notifyNow` (Task 3); `pushSender()` (Task 1).
- Produces these data attributes for the e2e:
  - `data-notif-link` (bell), `data-push-on`, `data-push-state` (`unsupported | ios-guide | denied | ready | on`), `data-push-device` (one per device, holding its id);
  - `data-push-remove`, `data-push-test`, `data-pref` (one per alert id), `data-prefs-save`, `data-prefs-saved`;
  - `data-push-off` (no keys) and `data-push-hint` (home).

- [ ] **Step 1: Icons.** Write `scripts/make-admin-icons.mjs`. It renders `app/icon.svg` in headless Chrome, using `open` and `shot` from `scripts/e2e/browser.mjs`, at 192 and 512 on the brand's paper background. It also renders a 512 maskable copy with the mark at 70 % in the centre. Write the files to `public/`.

```js
// node scripts/make-admin-icons.mjs  — writes public/admin-icon-{192,512,maskable}.png
import { readFileSync, writeFileSync } from "node:fs";
import { open, sleep } from "./e2e/browser.mjs";
const svg = readFileSync(new URL("../app/icon.svg", import.meta.url), "utf8");
for (const [name, size, pct] of [["192", 192, 100], ["512", 512, 100], ["maskable", 512, 70]]) {
  const b = await open(size, size);
  const html = `<body style="margin:0;background:#f4efe6;display:grid;place-items:center;width:${size}px;height:${size}px"><div style="width:${pct}%;height:${pct}%">${svg.replace("<svg ", '<svg width="100%" height="100%" ')}</div></body>`;
  await b.send("Page.navigate", { url: `data:text/html;base64,${Buffer.from(html).toString("base64")}` });
  await sleep(500);
  const r = await b.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(new URL(`../public/admin-icon-${name}.png`, import.meta.url), Buffer.from(r.data, "base64"));
  await b.close?.();
}
```

Check `open()`'s return for a `close`. If there is none, kill the spawned Chrome the way other scripts do. Then run it outside the sandbox and check that `sips -g pixelWidth public/admin-icon-512.png` gives 512. Use the paper colour from `app/globals.css` (`--paper` or similar) if it differs from `#f4efe6`.

- [ ] **Step 2: Manifest route** `app/admin-manifest.webmanifest/route.ts`. It lives outside `/admin`, so the login redirect in `proxy.ts` never touches it.

```ts
export const dynamic = "force-static";
export function GET() {
  return Response.json({
    name: "Interya Admin", short_name: "Interya", start_url: "/admin", scope: "/admin", display: "standalone",
    background_color: "#f4efe6", theme_color: "#f4efe6", lang: "fr",
    icons: [
      { src: "/admin-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/admin-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/admin-icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }, { headers: { "Content-Type": "application/manifest+json" } });
}
```

- [ ] **Step 3: Service worker** `public/admin-sw.js`

```js
// Interya admin: shows phone alerts and opens the page they are about. Nothing is cached.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Interya", body: e.data ? e.data.text() : "" }; }
  const url = typeof d.url === "string" && d.url.startsWith("/admin") ? d.url : "/admin";
  e.waitUntil(self.registration.showNotification(d.title || "Interya", {
    body: d.body || "", tag: d.tag, data: { url }, icon: "/admin-icon-192.png", badge: "/admin-icon-192.png",
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = e.notification.data?.url || "/admin";
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) if (new URL(c.url).pathname.startsWith("/admin")) { await c.focus(); return c.navigate(url); }
    return self.clients.openWindow(url);
  })());
});
```

- [ ] **Step 4: Layout.** In `app/admin/(app)/layout.tsx`, add:

```ts
import { Bell } from "lucide-react";
import Link from "next/link";
export const metadata = { manifest: "/admin-manifest.webmanifest", appleWebApp: { capable: true, title: "Interya", statusBarStyle: "default" as const } };
```
In the topbar, replace `<span className="meta">{me.name}</span>` with:
```tsx
        <span className="topbar-end">
          <span className="meta">{me.name}</span>
          <Link href="/admin/notifications" className="icon-btn" aria-label="Notifications" data-notif-link>
            <Bell aria-hidden="true" strokeWidth={1.75} />
          </Link>
        </span>
```

- [ ] **Step 5: Actions** `app/admin/(app)/notifications/actions.ts`

```ts
"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/session";
import { ALERTS, isAlert } from "@/lib/push/alerts";
import { testNow } from "@/lib/push/server";
import { supabaseServer } from "@/lib/supabase/server";

export type PushState = { ok?: boolean; error?: string; seq: number };

export async function subscribe(s: { endpoint: string; p256dh: string; auth: string; label: string }): Promise<{ ok: boolean }> {
  await requireStaff();
  if (typeof s?.endpoint !== "string" || !/^https?:\/\//.test(s.endpoint)) return { ok: false };
  const { error } = await (await supabaseServer()).rpc("push_subscribe", {
    p_endpoint: s.endpoint.slice(0, 1000), p_p256dh: String(s.p256dh).slice(0, 200), p_auth: String(s.auth).slice(0, 100), p_label: String(s.label).slice(0, 60),
  });
  revalidatePath("/admin/notifications");
  return { ok: !error };
}

export async function unsubscribe(_: PushState, f: FormData): Promise<PushState> {
  await requireStaff();
  const seq = Number(f.get("seq")) + 1;
  const { error } = await (await supabaseServer()).from("push_subscriptions").delete().eq("id", String(f.get("id")));
  revalidatePath("/admin/notifications");
  return { seq, ok: !error, error: error ? "La suppression n'a pas marché." : undefined };
}

export async function savePrefs(_: PushState, f: FormData): Promise<PushState> {
  const me = await requireStaff();
  const seq = Number(f.get("seq")) + 1;
  const row: Record<string, unknown> = { user_id: me.id, updated_at: new Date().toISOString() };
  for (const k of Object.keys(ALERTS)) if (isAlert(k)) row[k] = f.get(k) === "on";
  const { error } = await (await supabaseServer()).from("notify_prefs").upsert(row as never);
  revalidatePath("/admin/notifications");
  return { seq, ok: !error, error: error ? "L'enregistrement n'a pas marché." : undefined };
}

export async function testPush(_: PushState, f: FormData): Promise<PushState> {
  const me = await requireStaff();
  const seq = Number(f.get("seq")) + 1;
  const t = await testNow(me.id);
  return { seq, ok: t.sent > 0, error: t.sent > 0 ? undefined : "Aucun appareil n'a reçu le test. Activez les notifications sur cet appareil." };
}
```

`requireStaff()` returns `{ id, name, role }`. Check `lib/auth/session.ts`, and use the id field it actually returns.

- [ ] **Step 6: Device control** `app/admin/(app)/notifications/PushDevice.tsx` (client)

```tsx
"use client";
import { useEffect, useState, useTransition } from "react";
import { subscribe } from "./actions";

type State = "checking" | "unsupported" | "ios-guide" | "denied" | "ready" | "on";
const key = (b64: string) => {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
const label = () => {
  const u = navigator.userAgent;
  return /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Mac/.test(u) ? "Mac" : /Windows/.test(u) ? "PC" : "Appareil";
};

export function PushDevice({ publicKey, endpoints }: { publicKey: string; endpoints: string[] }) {
  const [state, setState] = useState<State>("checking");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  useEffect(() => {
    (async () => {
      const ios = /iPhone|iPad/.test(navigator.userAgent);
      const installed = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState(ios && !installed ? "ios-guide" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin/" });
      const sub = await reg.pushManager.getSubscription();
      setState(sub && endpoints.includes(sub.endpoint) ? "on" : "ready");
    })().catch(() => setState("unsupported"));
  }, [endpoints]);

  const turnOn = () => start(async () => {
    setError(null);
    try {
      if ((await Notification.requestPermission()) !== "granted") return setState("denied");
      const reg = await navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin/" });
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(publicKey) }));
      const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const r = await subscribe({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, label: label() });
      if (r.ok) setState("on"); else setError("L'activation n'a pas marché. Réessayez.");
    } catch {
      setError("L'activation n'a pas marché sur ce navigateur.");
    }
  });

  return (
    <section className="card push-device" data-push-state={state}>
      {state === "on" && <p className="alert alert-good">Cet appareil reçoit les notifications.</p>}
      {state === "ready" && <button type="button" className="btn" onClick={turnOn} disabled={busy} data-push-on>Activer sur cet appareil</button>}
      {state === "denied" && <p className="alert alert-bad" role="alert">Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur (le cadenas à côté de l&apos;adresse), puis rechargez la page.</p>}
      {state === "unsupported" && <p className="meta">Ce navigateur ne reçoit pas de notifications. Sur Android, utilisez Chrome ; sur iPhone, ajoutez d&apos;abord l&apos;admin à l&apos;écran d&apos;accueil.</p>}
      {state === "ios-guide" && (
        <div data-ios-guide>
          <p><strong>Sur iPhone, ajoutez d&apos;abord l&apos;admin à l&apos;écran d&apos;accueil :</strong></p>
          <ol className="steps">
            <li>Touchez le bouton Partager, en bas de Safari.</li>
            <li>Choisissez « Sur l&apos;écran d&apos;accueil », puis « Ajouter ».</li>
            <li>Ouvrez Interya depuis l&apos;écran d&apos;accueil et revenez sur cette page.</li>
          </ol>
        </div>
      )}
      {error && <p className="alert alert-bad" role="alert">{error}</p>}
    </section>
  );
}
```

- [ ] **Step 7: Choices form** `app/admin/(app)/notifications/PrefsForm.tsx` (client)

```tsx
"use client";
import { useActionState } from "react";
import { ALERTS, type Alert } from "@/lib/push/alerts";
import { type PushState, savePrefs } from "./actions";

const GROUPS = ["Demandes", "Commandes", "Résumés"] as const;

export function PrefsForm({ prefs, manager }: { prefs: Record<Alert, boolean>; manager: boolean }) {
  const [s, act, busy] = useActionState<PushState, FormData>(savePrefs, { seq: 0 });
  const shown = (Object.keys(ALERTS) as Alert[]).filter((k) => manager || !["late_orders", "balance_due", "weekly_summary"].includes(k));
  return (
    <form action={act} className="card prefs">
      <input type="hidden" name="seq" value={s.seq} />
      {GROUPS.map((g) => {
        const items = shown.filter((k) => ALERTS[k].group === g);
        return items.length ? (
          <fieldset key={g}>
            <legend>{g}</legend>
            {items.map((k) => (
              <label key={k} className="check-row">
                <input type="checkbox" name={k} defaultChecked={prefs[k]} data-pref={k} />
                <span>{ALERTS[k].label}</span>
              </label>
            ))}
          </fieldset>
        ) : null;
      })}
      {/* hidden alerts keep their value for staff */}
      {(Object.keys(ALERTS) as Alert[]).filter((k) => !shown.includes(k) && prefs[k]).map((k) => <input key={k} type="hidden" name={k} value="on" />)}
      <button className="btn" disabled={busy} data-prefs-save>Enregistrer</button>
      {s.ok && <p className="alert alert-good" data-prefs-saved key={s.seq}>Enregistré.</p>}
      {s.error && <p className="alert alert-bad" role="alert">{s.error}</p>}
    </form>
  );
}
```

- [ ] **Step 8: The page** `app/admin/(app)/notifications/page.tsx`

```tsx
import { BellOff } from "lucide-react";
import { requireStaff } from "@/lib/auth/session";
import { pushSender } from "@/lib/integrations/push";
import type { Alert } from "@/lib/push/alerts";
import { supabaseServer } from "@/lib/supabase/server";
import { DeviceRow, TestButton } from "./DeviceRow";
import { PrefsForm } from "./PrefsForm";
import { PushDevice } from "./PushDevice";

export const metadata = { title: "Notifications" };

export default async function Notifications() {
  const me = await requireStaff();
  const head = (
    <header className="page-head"><div><h1>Notifications</h1><p className="meta">Les alertes de l&apos;atelier sur votre téléphone. Chacun choisit les siennes.</p></div></header>
  );
  const push = pushSender();
  if (!push) return (<>{head}<p className="card empty" data-push-off><BellOff aria-hidden="true" strokeWidth={1.75} /><span>Les notifications ne sont pas encore activées pour l&apos;atelier. Les e-mails continuent d&apos;arriver comme avant.</span></p></>);
  const sb = await supabaseServer();
  const [{ data: subs }, { data: prefs }] = await Promise.all([
    sb.from("push_subscriptions").select("id, endpoint, label, created_at, last_ok_at").order("created_at"),
    sb.rpc("my_notify_prefs"),
  ]);
  return (
    <>
      {head}
      <PushDevice publicKey={push.publicKey} endpoints={(subs ?? []).map((s) => s.endpoint)} />
      {!!subs?.length && (
        <section className="card">
          <h2>Vos appareils</h2>
          <ul className="list devices">{subs.map((s) => <DeviceRow key={s.id} id={s.id} label={s.label} since={s.created_at} />)}</ul>
          <TestButton />
        </section>
      )}
      <h2>Ce que vous recevez</h2>
      <PrefsForm prefs={(prefs ?? {}) as Record<Alert, boolean>} manager={me.role === "manager"} />
    </>
  );
}
```

`app/admin/(app)/notifications/DeviceRow.tsx` (client), with the remove button and the test button:

```tsx
"use client";
import { useActionState } from "react";
import { type PushState, testPush, unsubscribe } from "./actions";

const day = (iso: string) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "Africa/Casablanca" }).format(new Date(iso));

export function DeviceRow({ id, label, since }: { id: string; label: string; since: string }) {
  const [s, act, busy] = useActionState<PushState, FormData>(unsubscribe, { seq: 0 });
  return (
    <li data-push-device={id} className="device-row">
      <span><strong>{label}</strong> <span className="meta">depuis le {day(since)}</span></span>
      <form action={act}>
        <input type="hidden" name="id" value={id} /><input type="hidden" name="seq" value={s.seq} />
        <button className="btn btn-quiet btn-small" disabled={busy} data-push-remove>Retirer</button>
      </form>
      {s.error && <p className="alert alert-bad" role="alert">{s.error}</p>}
    </li>
  );
}

export function TestButton() {
  const [s, act, busy] = useActionState<PushState, FormData>(testPush, { seq: 0 });
  return (
    <form action={act}>
      <input type="hidden" name="seq" value={s.seq} />
      <button className="btn btn-quiet" disabled={busy} data-push-test>Envoyer un test</button>
      {s.ok && <p className="alert alert-good" key={s.seq} data-push-tested>Test envoyé.</p>}
      {s.error && <p className="alert alert-bad" role="alert">{s.error}</p>}
    </form>
  );
}
```

- [ ] **Step 9: Home hint.** In `app/admin/(app)/page.tsx`, near the top of the page body, show this when `pushSender()` is set and the user has no subscription. Run a head count on `push_subscriptions` with the user's server client; RLS limits it to their own rows.

```tsx
{pushOn && !hasDevice && (
  <p className="card hint" data-push-hint>
    <Bell aria-hidden="true" strokeWidth={1.75} />
    <span>Recevez les nouvelles demandes sur votre téléphone. <Link href="/admin/notifications">Activer les notifications</Link></span>
  </p>
)}
```

- [ ] **Step 10: CSS** in `app/admin/admin.css`

```css
.topbar-end { display: flex; align-items: center; gap: .5rem; }
.icon-btn { display: inline-grid; place-items: center; min-width: 44px; min-height: 44px; border-radius: 999px; color: inherit; }
.icon-btn:hover { background: var(--line, rgba(0,0,0,.06)); }
.icon-btn svg { width: 20px; height: 20px; }
.push-device .steps { margin: .5rem 0 0; padding-left: 1.25rem; display: grid; gap: .35rem; }
.devices .device-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; padding: .5rem 0; }
.prefs fieldset { border: 0; padding: 0; margin: 0 0 1rem; }
.prefs legend { font-weight: 600; margin-bottom: .25rem; }
.check-row { display: flex; align-items: center; gap: .75rem; min-height: 44px; cursor: pointer; }
.check-row input { width: 20px; height: 20px; }
.hint { display: flex; gap: .75rem; align-items: center; }
```

Reuse existing tokens from `admin.css` where they exist (look up the line and border variable names) instead of the fallbacks.

- [ ] **Step 11: Check** — run `npm run check` and `npx vitest run`. Expected: pass.
- [ ] **Step 12: Commit** — `git add -A public/admin-* public/admin-sw.js scripts/make-admin-icons.mjs app/admin-manifest.webmanifest "app/admin/(app)" app/admin/admin.css && git commit -m "Admin as a phone app: manifest, service worker, notifications page, bell and home hint"`

---

### Task 7: Stand-in push service, browser test, docs

**Files:**
- Create: `scripts/e2e/push-fake.mjs`, `scripts/e2e/push.mjs`
- Modify: `docs/admin-setup.md`, `docs/plans/2026-11-19-admin-phase-9-automations.md`, this plan (a "Changes while building" section)

- [ ] **Step 1: Stand-in** `scripts/e2e/push-fake.mjs`

```js
// A stand-in push service on this machine: keeps what it was sent; /push/gone-* answers 410.
//   node scripts/e2e/push-fake.mjs 3196
import { createServer } from "node:http";
const port = Number(process.argv[2] ?? 3196);
let sent = [];
createServer((req, res) => {
  if (req.method === "GET" && req.url === "/sent") { res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify(sent)); }
  if (req.method === "DELETE" && req.url === "/sent") { sent = []; res.writeHead(204); return res.end(); }
  const m = req.url?.match(/^\/push\/([\w-]+)$/);
  if (req.method === "POST" && m) {
    const chunks = []; req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const ok = /^vapid t=.+, k=/.test(req.headers.authorization ?? "") && req.headers["content-encoding"] === "aes128gcm";
      sent.push({ id: m[1], ok, bytes: Buffer.concat(chunks).length, at: Date.now() });
      res.writeHead(m[1].startsWith("gone-") ? 410 : ok ? 201 : 400); res.end();
    });
    return;
  }
  res.writeHead(404); res.end();
}).listen(port, "127.0.0.1", () => console.log(`push stand-in on ${port}`));
```

- [ ] **Step 2: Browser test** `scripts/e2e/push.mjs`. Same top as `scripts/e2e/whatsapp.mjs`: local Supabase only, `svc`, the `team` seed state, `checker`, and `open` from `browser.mjs`. Arguments are `base W H pushUrl`. Steps:

  1. `DELETE ${pushUrl}/sent`. Delete the team's existing `push_subscriptions` with `svc`. Reset the staff `notify_prefs` with `svc.from("notify_prefs").delete().eq("user_id", team.staff.id)`.
  2. Open the browser. Before navigating, grant permission and stub the push manager:

```js
const b = await open(w, h);
await b.send("Browser.grantPermissions", { permissions: ["notifications"], origin: new URL(base).origin });
const id = `e2e-${w}-${Date.now()}`;
const ecdh = createECDH("prime256v1"); ecdh.generateKeys();
const fake = { endpoint: `${pushUrl}/push/${id}`, keys: { p256dh: ecdh.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url") } };
await b.send("Page.addScriptToEvaluateOnNewDocument", { source: `
  (() => { const sub = ${JSON.stringify(fake)};
    const obj = { endpoint: sub.endpoint, toJSON: () => sub, unsubscribe: async () => true };
    let has = false;
    PushManager.prototype.getSubscription = async function () { return has ? obj : null; };
    PushManager.prototype.subscribe = async function () { has = true; return obj; };
  })();` });
```
  3. Sign in as staff, as in `whatsapp.mjs`. Check the home page shows `[data-push-hint]`. Tap `[data-notif-link]`, then wait for `location.pathname === '/admin/notifications'`.
  4. Check `[data-push-state="ready"]`, tap `[data-push-on]`, and wait for `[data-push-state="on"]`. Reload: one `[data-push-device]`, and `push_subscriptions` has `endpoint = fake.endpoint` for the staff user.
  5. Check `[data-pref="new_request"]` is checked and `[data-pref="weekly_summary"]` is absent (staff). Untick `[data-pref="morning_brief"]`, tap `[data-prefs-save]`, and wait for `[data-prefs-saved]`. Check `notify_prefs.morning_brief === false` for the staff user. Tick it again and save.
  6. Tap `[data-push-test]` and wait for `[data-push-tested]`. Check that `GET ${pushUrl}/sent` has one entry for `id` with `ok: true` and `bytes > 0`.
  7. Clear `/sent`. Send a request through the contact form: open `${base}/fr/contact` in a second tab with `open(w, h)` and fill it the way `scripts/e2e/requests.mjs` does. Wait up to 10 s until `/sent` has exactly one entry for `id`, then wait 3 s more and check it is still one.
  8. Clear `/sent`. Set the brief due now with `svc.from("automations").update({ enabled: true, wait: 5 }).eq("id", "morning_brief")`. Make sure something is waiting: the request from step 7 is unanswered. Delete any `automation_sends` row with `key = 'morning_brief'` and subject `like ${team.staff.id}:%`. Call `POST ${base}/api/cron` with `Authorization: Bearer ${process.env.CRON_SECRET}` twice. `/sent` must have exactly one entry for `id`.
  9. Gone device: with `svc.rpc("push_subscribe")` impossible as service, insert directly with `svc.from("push_subscriptions").insert({ user_id: team.staff.id, endpoint: \`${pushUrl}/push/gone-${id}\`, p256dh: fake.keys.p256dh, auth: fake.keys.auth, label: "Vieux" })`. Tap `[data-push-test]` again. Within 5 s, that row is gone from the table.
  10. At this width: `document.documentElement.scrollWidth <= innerWidth`, and every `button, [data-pref], .check-row, .icon-btn` on the page is at least 44 px tall. Check `b.errors` is empty.
  11. iPhone guide: open a new browser and set `Emulation.setUserAgentOverride` to an iPhone Safari UA. Then delete `window.PushManager` with `Page.addScriptToEvaluateOnNewDocument` (`delete window.PushManager;`), sign in, and open `/admin/notifications`. It must show `[data-push-state="ios-guide"]` with three steps.
  12. Remove: back in the first browser, tap `[data-push-remove]` on the device. The row disappears, and the table has no row for `fake.endpoint`.
  13. Restore `morning_brief` (enabled, wait 8). `done()`.

- [ ] **Step 3: Run it.** Generate local-only VAPID keys in the scratchpad (never in the repo):

```bash
SP=<scratchpad>; node -e "const w=require('web-push');const k=w.generateVAPIDKeys();console.log('VAPID_PUBLIC_KEY='+k.publicKey+'\nVAPID_PRIVATE_KEY='+k.privateKey)" > $SP/vapid.env
node scripts/e2e/push-fake.mjs 3196 & echo $! > $SP/push.pid
set -a; . $SP/vapid.env; set +a
export PUSH_API_URL=http://127.0.0.1:3196 NEXT_PUBLIC_SITE_URL=http://localhost:3187 CRON_SECRET=$(cat $SP/cron.secret) RESEND_API_KEY=re_e2e EMAIL_FROM="Interya <atelier@example.com>" EMAIL_API_URL=http://localhost:3198
zsh $SP/rebuild.sh
for w h in 390 844 1440 900; do
  docker exec supabase_db_site psql -U postgres -qc "delete from public.rate_limits"
  node scripts/e2e/push.mjs http://localhost:3187 $w $h http://127.0.0.1:3196
  node scripts/e2e/automations.mjs http://localhost:3187 $w $h
  node scripts/e2e/requests.mjs http://localhost:3187 $w $h
done
```
Expected: ALL PASSED for each. The mail stand-in on 3198 must be running, as for `automations.mjs`.

Then rebuild **without** the VAPID keys and rerun `requests.mjs` and `automations.mjs` at both widths (unchanged). Then open `/admin/notifications` once and check `[data-push-off]`.

- [ ] **Step 4: Docs.**
  - In `docs/admin-setup.md`, add a section "## Notifications sur téléphone (phase 9d)" covering:
    - generate the two keys once on your computer with `npx web-push generate-vapid-keys`;
    - put them in Vercel as `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (Production and Preview), and redeploy;
    - each person opens Interya, taps the bell and taps "Activer sur cet appareil";
    - on iPhone, first Partager → "Sur l'écran d'accueil", then open it from there.
  - In the phase-9 plan, mark the phone-notifications line of 9b as "(built in 9d; switched off until the VAPID keys; plan: 2026-11-20-admin-phase-9d-push.md)".
  - Add a "## Changes while building" section to this plan.

- [ ] **Step 5: Full checks** — run `npm run check && npm run check:secrets && npx vitest run && npx vitest run -c vitest.db.config.ts`. Expected: all pass.
- [ ] **Step 6: Commit, push, PR** — commit with "Push: stand-in service, browser test, setup docs". Push `feat/admin-push` and open a PR titled "Admin phase 9d: phone alerts and the morning brief". Wait for CI. **Ask the user before pushing `20261203000001_push.sql` to production**, then dry-run, push, merge and retest live: `/admin-manifest.webmanifest` 200, `/admin-sw.js` 200, and `/admin/notifications` redirects to login.

## Changes while building

- Postgres's time zone data puts Africa/Casablanca at UTC+0 on some dates; the brief's DB test uses hours that are before and after 8:00 under either offset.
- `VAPID_SUBJECT` falls back to the site address only when it is `https:`, otherwise to a `mailto:` address: push services refuse an `http:` contact (`vapidSubject()`, unit-tested). Failed sends now log their reason (`[push] send failed: …`) in the server log.
- `web-push` is listed in `serverExternalPackages` so the server loads it as-is.
- The desktop layout hides the top bar, so the sidebar's footer has a "Notifications" link (`data-notif-link-desk`) next to "Se déconnecter"; the bell stays for phones.
- The test browser now reports a page error's message instead of "Uncaught".
