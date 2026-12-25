# Launch and handover: from today's site to the client's hands

One ordered list for the launch. Each step says who does it:

- **dev**: whoever works on the repo (a person or an AI). No owner time needed.
- **owner**: Interya's developer-owner. Business calls, payments, and the yes that `AGENTS.md` asks for.
- **client**: the atelier. Sends data or opens accounts that must be in its name.

Tracked in Linear as CON-324. Tick a step there when it is done.

## Where things stand (checked 2026-12-19)

| What | State |
|---|---|
| Public site | Live at https://www.interya.ma since 2026-12-24 (CON-116); `interya.ma` redirects there, and https://interyamaison.vercel.app still answers so that older links keep working. `/fr` and `/fr/catalogue` answer 200. No maintenance redirect (`MAINTENANCE_MODE` is not set). |
| Live database | Every migration in `main` is applied. `supabase db push --dry-run` says "Remote database is up to date". |
| Keys already in Vercel Production | Supabase (3), `NEXT_PUBLIC_SITE_URL`, `CRON_SECRET`, Sentry (4), `NEXT_PUBLIC_POSTHOG_KEY`, VAPID (2) |
| Keys missing in Vercel Production | `RESEND_API_KEY`, `EMAIL_FROM`, `ANTHROPIC_API_KEY`, CMI (3), `POSTHOG_PERSONAL_KEY`, `POSTHOG_PROJECT_ID` |

To check the key list again (names only, never values):

```bash
npx vercel env ls production
```

## 1. Freeze, then finish what is open (dev)

1. No new features until the handover. Only fixes and the steps below.
2. Merge what is in review once CI is green (`gh pr list`).
3. Close the High issues that a client would see. On 2026-12-19: CON-323 (studio step menu on phone) and CON-281 (nightly browser run is red).
4. On the live site, at 390 × 844 and 1440 × 900, in fr and en, walk through: home, catalogue, a product, the studio, checkout up to the confirmation, the request form. Note anything wrong in Linear.

## 2. Accounts and running costs (owner, client)

Open them in the client's name, or move them to the client at step 6. The client pays the running costs.

| Service | Plan | Price | Why |
|---|---|---|---|
| Domain (.ma or .com) | yearly | about 150 to 300 MAD a year | The site's address, and the sender address for e-mail. CON-116. |
| Vercel | Pro | 20 USD a month | The free Hobby plan does not allow commercial sites. On Hobby, past 5,000 photo resizings a month, new photo sizes fail with 402; the `warm-photos` workflow turns red when that happens (CON-379). |
| Supabase | Pro | 25 USD a month | Daily backups of the live database. |
| Resend | Free | 0 | Up to 3,000 e-mails a month. |
| Anthropic API | pay as you go | depends on use; set a monthly limit in the Console | The shop advisor and the photo reading. |
| Sentry, PostHog | Free | 0 | Errors and site statistics. Already set up. |
| CMI | through the client's bank | bank fees | Card payment. Takes weeks; the shop works without it (cash on delivery, transfer, WhatsApp link). |

## 3. Keys that switch features on (owner adds, dev checks)

The owner pastes each key into Vercel, Settings, Environment Variables, Production. Keys never go in the repo, the database or a chat.

| Key | Switches on | After adding it, dev checks |
|---|---|---|
| `RESEND_API_KEY`, `EMAIL_FROM` (after the domain is verified in Resend) | E-mail to the atelier for every order and request, confirmations to clients, follow-ups | Send a test request; the atelier's address receives it |
| `ANTHROPIC_API_KEY` | The "Un conseil ?" advisor, photo reading, reply drafts (`docs/ai.md`). Not the admin's assistant: step 9 | Ask the advisor a price question on `/fr`; it answers with a catalogue price |
| `CMI_CLIENT_ID`, `CMI_STORE_KEY`, `CMI_GATEWAY_URL` | Card payment | One small real payment, then a refund |
| `POSTHOG_PERSONAL_KEY`, `POSTHOG_PROJECT_ID` | Statistics on the admin dashboard | The dashboard shows visits |

Then redeploy: Vercel, Deployments, the latest production deploy, Redeploy.

## 4. The domain (owner, then dev)

1. Owner buys the domain (CON-116).
2. Vercel, Settings, Domains: add it. Copy the DNS records Vercel shows into the registrar.
3. Resend, Domains: add it, copy its DNS records too. Wait for "Verified".
4. Dev: set `NEXT_PUBLIC_SITE_URL` to the new address and redeploy. In Supabase (live), Authentication, URL configuration: Site URL = the new address, and add `<site>/admin/auth/confirm` to the redirect URLs.
5. Dev: check `/sitemap.xml` and `/robots.txt` show the new address. Add the site to Google Search Console and send the sitemap.

## 5. The client's real data (client sends, owner or client enters it in the admin)

Everything in the shop today is test data. It is replaced from the admin, not in code (`docs/shop-setup.md`, "What the owner must send").

- [ ] Real catalogue: products, photos, prices (CON-167)
- [ ] Made-to-measure rates: glass per m², frame per metre, neon per metre, wood per m², wallpaper per m² (Admin, Boutique, Tarifs)
- [ ] Legal identifiers of the atelier: ICE, RC, IF, address (CON-117)
- [ ] Payment terms, deposit percentage, delivery prices and lead times by zone (CON-118)
- [ ] Bank details for transfers (RIB, IBAN, bank, account holder); receiver name for CashPlus and Wafacash; PayPal.me link if any
- [ ] Guarantee terms
- [ ] 5 to 10 real reviews
- [ ] Apple Pay and Google Pay, asked at the bank (CON-224)

When the last stand-in photo is replaced, remove the footer line that credits them (`docs/shop-setup.md`, "Stand-in photographs").

## 6. Legal (owner, client)

- Terms of sale, legal notice and privacy page show the atelier's real identifiers (CON-117).
- Morocco, law 09-08: the site collects names, phone numbers and addresses. The client files a declaration with the CNDP (cndp.ma). The privacy page names it once filed. If the admin's assistant is used, the declaration also covers it: client data sent to Anthropic, in the United States, and kept there 30 days (step 9).

## 7. Handover (owner)

1. Move the Vercel project to a team the client owns (Vercel, Settings, Transfer). Move the Supabase organisation, or add the client as owner. Domain in the client's name.
2. Give the client their logins through a password manager or in person. Never by WhatsApp or e-mail.
3. Create admin accounts for the client's staff (Admin, Réglages, Équipe), each with the right role.
4. Train them for an hour with `docs/owner-demo.md` as the script: a request, a quote, an order through production to delivery, an invoice.
5. Present the work: the client deck (Claude artifact "Interya: présentation client", CON-324).
6. Get a written sign-off that the work is accepted. Agree in writing on a maintenance plan (what is included, monthly price, response time).

## 8. The first week after launch (dev)

- Look at Sentry every day for new errors (`docs/runbooks/sentry.md`).
- Watch the first real orders go through, from the checkout to the admin and the e-mail.
- On 2026-12-23: the studio's field baselines (CON-62).

## 9. The admin's assistant (owner, dev)

It is off for everyone until `ASSISTANT_OPEN_TO` is set, even with a key. It can only read (ADR 0030, `docs/architecture/assistant.md`). In this order:

**Before**

1. Dev: finish the security review's second pass, at least on the panel and on the real model's resistance to hostile text (`docs/security/assistant.md`, CON-342 and CON-336).
2. Done: the owner approved the privacy paragraph on 2026-12-23 (`assistantFor` in `lib/legal.ts`, fr and en). It appears on the public page by itself with step 6. Ask again if its words change. They describe what the code does and are not legal advice.
3. Owner: file or complete the CNDP declaration (cndp.ma): clients' names, cities, messages, orders and amounts, sent to Anthropic in the United States, kept there 30 days. The list of fields is in `docs/security/assistant.md`, "What leaves the site". Ask the CNDP whether sending data abroad needs its own authorisation.

**Switch on, for the owner only**

4. Owner: in the Anthropic Console, set a monthly spending limit, create a key, and paste it into Vercel, Settings, Environment Variables, Production, as `ANTHROPIC_API_KEY`. Nobody else sees it, and it never goes in a chat. The same key also switches on the site's advisor, the photo reading and the reply drafts at the next deploy: they send what clients write or upload to Anthropic too, and **the privacy page does not name them yet**. Settle that first.
5. Owner: Admin, Réglages, Assistant: set the limit per person, the limit for the workshop and the month's budget. To be told at 80 %, turn notifications on for your phone.
6. Owner: in Vercel, add `ASSISTANT_OPEN_TO` = `owner`, then redeploy. A new value does nothing without a new deploy.
7. Dev: check that the owner sees the "Assistant" button and a manager does not, that one question is answered, that its cost shows in Réglages, Assistant, and that `/fr/legal/confidentialite` and `/en/legal/confidentialite` name Anthropic.

**The first 7 days: look every day**

| What | Where | Act when |
|---|---|---|
| Cost | Réglages, Assistant: "Aujourd'hui" and "Ce mois-ci" | the month is heading past its budget |
| Cache hits | same page, "Relu à prix réduit" (last 30 days), or the query below for one day | under 80 % |
| Refusals, cut answers | the query below | more than a few a day |
| Errors | Vercel, Logs, search `[admin assistant]` | any that repeats |

The owner runs this in Supabase, SQL Editor. It only reads, and shows no words from a conversation:

```sql
select (at at time zone 'Africa/Casablanca')::date as day,
       count(*) as calls,
       round(sum(cost_microusd) / 1e6, 2) as usd,
       round(100.0 * sum(cache_read_tokens) / nullif(sum(input_tokens + cache_read_tokens + cache_write_tokens), 0)) as cache_pct,
       count(*) filter (where stop_reason = 'refusal') as refusals,
       count(*) filter (where stop_reason in ('cut', 'max_tokens')) as cut_short,
       count(*) filter (where stop_reason = 'turned_away') as provider_busy,
       count(*) filter (where state = 'open' and at < now() - interval '10 minutes') as never_finished
  from public.assistant_usage
 where at > now() - interval '7 days'
 group by 1 order by 1 desc;
```

**Then the team**

8. Owner: after 7 quiet days, set `ASSISTANT_OPEN_TO` = `team` and redeploy. Show the team the guide: the "?" in the assistant's own header, or Aide, "Demander à l'assistant".

**To stop it**

- At once, with no deploy: Réglages, Assistant, "Tout l'atelier, par jour" = 0. The button stays, and no call is made.
- Completely: remove `ASSISTANT_OPEN_TO` and redeploy. The button goes, and so does the privacy paragraph. Removing the key instead also stops the advisor, the photo reading and the reply drafts.
