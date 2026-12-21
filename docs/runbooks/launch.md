# Launch and handover: from today's site to the client's hands

One ordered list for the launch. Each step says who does it:

- **dev**: whoever works on the repo (a person or an AI). No owner time needed.
- **owner**: Interya's developer-owner. Business calls, payments, and the yes that `AGENTS.md` asks for.
- **client**: the atelier. Sends data or opens accounts that must be in its name.

Tracked in Linear as CON-324. Tick a step there when it is done.

## Where things stand (checked 2026-12-19)

| What | State |
|---|---|
| Public site | Live at https://interyamaison.vercel.app. `/fr` and `/fr/catalogue` answer 200. No maintenance redirect (`MAINTENANCE_MODE` is not set). |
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
| `ANTHROPIC_API_KEY` | The "Un conseil ?" advisor, photo reading, reply drafts (`docs/ai.md`) | Ask the advisor a price question on `/fr`; it answers with a catalogue price |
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
- Morocco, law 09-08: the site collects names, phone numbers and addresses. The client files a declaration with the CNDP (cndp.ma). The privacy page names it once filed.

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
