# Admin phase 9: automations and notifications

Spec: `docs/specs/2026-11-18-admin-panel-design.md`, sections 11 and 12, and the rule
"scheduled jobs run hourly; each job marks what it sent". Split in three PRs.

## The hourly trigger (decided)

Vercel's free plan runs crons once a day, and the Resend key must stay in Vercel, so the
database cannot send mail itself. A **GitHub Actions workflow** calls `GET /api/cron` every
hour with `Authorization: Bearer <CRON_SECRET>`; the secret lives only in GitHub's secrets
and Vercel's env. Vercel's own daily cron calls the same route as a backup (Vercel sends
the same header when `CRON_SECRET` is set). Without `CRON_SECRET` the route answers 503 and
nothing runs. Running twice sends nothing twice: every send is written to a ledger first.

## 9a: the scheduler, atelier alerts, quote follow-up, weekly summary (built)

**Data** (migration `20261130000001_automations.sql`):
- `automations`: one row per job, `id` (`auto_reply`, `unanswered`, `quote_followup`,
  `late_orders`, `balance_due`, `weekly_summary`), `enabled`, `wait` (hours, days or the hour of the morning, per job),
  `version`/`updated_*`. Everyone signed in reads it; the manager (aal2) changes it.
  Defaults: auto reply on; unanswered after 24 h; quote follow-up after 3 days; late
  orders each morning; balance due 3 days after delivery; weekly summary Monday morning.
- `automation_sends`: the ledger, `(key, subject)` unique, `at`, `ok` (null while claimed), `detail`.
  Subject is the request, quote or order id, or the day / ISO week for digests.
  Read by the manager; written only by the service functions.
- `automation_due(p_now)`: security definer, service role only. Returns what is due and
  not yet in the ledger, in Oujda's days, demo clients left out:
  - unanswered: requests still `new`, no first reply, not spam or duplicate, older than
    `wait` hours, at most 7 days old (switching mail on never floods old ones);
  - quote_followup: quotes `sent`, not superseded or decided, sent at least `wait` days
    ago, still valid, at most 30 days old; with the client's e-mail and language;
  - late_orders: open orders past `due_on` (one digest a day);
  - balance_due: delivered orders still owing, delivered at least `wait` days ago;
  - weekly_summary: due on Monday from 8:00 Oujda time, once per ISO week.
- `automation_claim(p_key, p_subjects)` inserts into the ledger and returns only what this
  call took (two runs at once send once); `automation_done(p_key, p_subjects, p_ok, p_detail)`
  keeps what was sent and gives back what failed, so the next hour retries it.
- the auto reply on new requests reads `automations.auto_reply.enabled`.

**Server**:
- `lib/automations/run.ts`: `runAutomations({ db, sender, now, business, siteUrl })` claims
  then sends, never throws, returns a report `{ key: { due, sent, failed } }`; tested with
  the fake sender and a fake db.
- `lib/automations/messages.ts`: atelier digests in French (unanswered, late, balance due,
  weekly summary built from `dashboard()` of last week); the client follow-up in the
  client's language with their private link.
- `app/api/cron/route.ts`: checks the bearer secret in constant time, runs, answers JSON.
- `vercel.json` daily cron; `.github/workflows/cron.yml` hourly (`7 * * * *`), skipped
  when the repository has no `CRON_URL`/`CRON_SECRET` secrets.
- `EMAIL_API_URL` (localhost only) lets the e2e point Resend calls at a local stand-in.

**Admin**:
- Réglages, Automatisations (manager): each job with its switch and timing, what it last
  sent, and "Lancer maintenant".
- Home: "Devis à relancer": quotes due a follow-up whose client has no e-mail, with the
  quote's WhatsApp button one tap away.

**Tests**: DB (due lists, ledger once-only, RLS, demo left out, bad input), unit (run with
fakes, messages, secret check), e2e (settings at 390 and 1440, route refuses without the
secret, a run against the stand-in mail server sends each alert once, a second run sends
nothing, home card).

## 9b: reviews (built) and phone notifications

- Review request N days after delivery (client e-mail, or a WhatsApp message ready to send);
  the client's link gets a review form once delivered; reviews land in the admin to
  approve (#29), shown on the site only when approved.
- (Built in 9d, switched off until the VAPID keys; plan: 2026-11-20-admin-phase-9d-push.md.)
  Web-app phone notifications (Web Push, VAPID keys in Vercel), subscriptions per device,
  and each user chooses their alerts.

## 9c: WhatsApp Cloud API (built, switched off until the keys; plan: 2026-11-19-admin-phase-9c-whatsapp.md)

- `lib/integrations/whatsapp.ts` with approved templates and a fake; the webhook checks
  Meta's signature, stores each event once, and puts client replies in the request's
  history. Until the keys are in Vercel the one-tap links stay as they are.
