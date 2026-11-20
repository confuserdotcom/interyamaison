# Admin phase 9d: phone alerts and the morning brief

Closes phase 9 (the "web-app phone notifications" half of 9b in
`docs/plans/2026-11-19-admin-phase-9-automations.md`). Later automations
(client reminders, restocking) reuse what this builds.

## Decisions taken

- **Own Web Push**, not OneSignal, Firebase or Telegram. The `web-push`
  library and the admin's own service worker, two VAPID keys in Vercel. No running cost,
  no other company sees the data.
- **Phones are a mix.** Android and desktop browsers work straight away. On an
  iPhone, push works only once the admin is on the home screen (iOS 16.4+),
  so iPhones that aren't installed get a short guide instead of the button.
- **New requests and WhatsApp messages alert at once**; the other alerts stay on the
  hourly job.
- **Default alerts by role**; each person changes their own.
- **Morning brief at 8:00 Oujda time, every day** (Sunday included), only when
  something is waiting.
- Switched off until `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT`
  are in Vercel: the settings page and the buttons hide, nothing sends.

## Alerts

| Alert | When | Staff default | Manager default |
|---|---|---|---|
| `new_request` | at once, after a request is saved (not spam) | on | on |
| `whatsapp_in` | at once, after a client's WhatsApp message is stored | on | on |
| `unanswered` | hourly job, the existing 24 h digest | off | on |
| `late_orders` | hourly job, the existing morning digest | off | on |
| `balance_due` | hourly job, the existing digest | off | on |
| `review_new` | hourly job, once per new review (ledger subject `push:<review id>`) | on | on |
| `weekly_summary` | hourly job, Monday | off | on |
| `morning_brief` | hourly job, from 8:00 | on | on |

E-mail alerts stay as they are; push is added next to them, never instead.

**Wording:** French, short, no phone numbers or e-mail addresses on the lock
screen. A first name, a city and a number at most:
"Nouvelle demande D-2026-0142 · Salma, Oujda". Tapping opens the page the
alert is about (the request, the order, `/admin/reviews`, or the home page).

**Morning brief:** one per person per day.
- Staff: today's visits and deliveries, requests without a reply, late orders.
- Manager: the same, plus money still owed and reviews to read.
- Example: "Aujourd'hui : 2 visites, 1 livraison, 3 demandes sans réponse".
- Nothing sent on a day with nothing to say. Demo clients left out.
- Its own row in Automatisations (switch and hour, default 8).

## Data

Migration `20261203000001_push.sql`:

- `push_subscriptions`: `id`, `user_id` (profiles), `endpoint` (unique),
  `p256dh`, `auth`, `label` (e.g. "iPhone", from the user agent), `created_at`,
  `last_ok_at`, `fails`. A person reads, adds and deletes only their own;
  the service role reads all for sending.
- `notify_prefs`: `user_id` primary key, one boolean per alert above. A missing
  row means the role defaults (a function `notify_defaults(role)`), so new users need nothing.
  A person reads and changes only their own row.
- `push_recipients(p_alert text)`: security definer, service role only. Returns
  the subscriptions of active users who have that alert on (own row or
  role default).
- `automations` gets the `morning_brief` row (on, wait = 8) and the id check
  list grows; `automation_due` gets a `morning_brief` list: one entry per active
  user from `wait` o'clock Oujda time, subject `user_id:YYYY-MM-DD`, with the
  counts above for that user's role. The existing ledger
  (`automation_claim`/`automation_done`) keeps it once a day per person.
- Instant alerts use the same ledger with subject `push:<request id>` or
  `push:<wamid>`, so a retry never alerts twice.

## Server

- `lib/integrations/push.ts`, the usual integration shape:
  `pushSender()` (null without keys), `fakePush` for tests, and a local
  stand-in URL for the browser tests. `send(sub, payload)` returns
  `ok | gone | failed`.
- `lib/push/notify.ts`: `notify(alert, payload)` reads `push_recipients`,
  sends to each device in parallel and never throws. `gone` (404/410) deletes the
  subscription; `failed` adds one to `fails`, and 10 fails in a row delete
  it. Each send is logged in `integration_events` (no payload content).
- `lib/push/messages.ts`: the title, body and URL for each alert, and the brief.
- Hooks:
  - `notifyNewRequest` (lib/requests/submit.ts) also pushes `new_request`;
  - the WhatsApp webhook's `after()` pushes `whatsapp_in`;
  - `runAutomations` pushes the hourly alerts next to their e-mails;
  - `runAutomations` also sends the `morning_brief`.
- Server actions in `app/admin/(app)/settings/notifications/actions.ts`:
  `subscribe(sub, label)`, `unsubscribe(id)`, `savePrefs(form)`,
  `testPush()` (to the caller's own devices).

## Phone side

- `app/manifest.ts` scoped to `/admin`: name "Interya Admin", icons
  (192, 512, maskable), `display: standalone`, start `/admin`.
- `public/admin-sw.js`, scope `/admin/`: shows the alert on `push`, opens or
  focuses the right page on `notificationclick`. Nothing cached; this is not an
  offline app.
- **Réglages → Notifications** (every signed-in user):
  - "Activer sur cet appareil" asks the browser's permission and subscribes;
  - the list of their devices, each with "Retirer";
  - their alert switches, grouped "Demandes", "Commandes", "Résumés";
  - "Envoyer un test";
  - an iPhone in Safari that isn't installed sees the three-step "Ajouter à
    l'écran d'accueil" guide instead of the button;
  - permission refused: says how to allow it again in the browser's settings;
  - no VAPID keys: the page says notifications aren't switched on yet.
- Home page: a one-time hint "Recevez les nouvelles demandes sur votre
  téléphone" linking to that page, until the person has a device or closes it.

## Errors

- A push that fails never blocks the request, the webhook or the hourly run.
- An expired device cleans itself up; the person sees it gone from the list.
- Two hourly runs at once send the brief once (ledger).
- Keys missing: no sending, no errors, the UI hides.

## Tests

- Unit:
  - recipients by role and prefs;
  - each alert's message and URL;
  - the brief's wording, and nothing when everything is zero;
  - `gone` deletes the device, 10 fails delete it;
  - `notify` never throws.
- DB:
  - RLS on both tables (own rows only, anon nothing);
  - `push_recipients` service-only and respects prefs and inactive users;
  - the brief is due once a day per user from the hour, demo clients left out;
  - the automations count grows to 9.
- e2e at 390×844 and 1440×900, against a stand-in push service:
  - the settings page turns alerts on (permission granted in the test browser);
  - a switch saves;
  - "Envoyer un test" reaches the stand-in;
  - a site request makes exactly one push;
  - a brief run twice sends once;
  - the iPhone guide shows with an iPhone user agent;
  - no sideways scroll, controls at least 44 px.
- A rebuild without keys: page hidden, existing e2e (requests, automations) unchanged.

## Out of scope

Per-person quiet hours, alert sounds, sending to clients by push (clients
stay on e-mail and WhatsApp), offline admin.
