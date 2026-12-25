# Admin setup

## Local
1. Start Docker Desktop. Keep about 10 GB free on the disk: the database images need it.
2. `npm run db:start`, then `npx supabase status -o env` and copy the URL, anon key and service role key into `.env.local` (see `.env.example`). These local keys are public demo keys; never put real keys there.
3. `npm run db:reset && npm run db:seed-users`. Local logins are in `scripts/db/seed-users.mjs`; the manager's authenticator secret is in `scripts/db/.seed-state.json` (git-ignored).
4. `npm run dev`, open http://localhost:3000/admin.

Phases 1 and 2 run only Postgres, Auth and the REST API locally (`supabase/config.toml` turns the rest off). Later phases switch storage back on.

### Tests
- `npm run check`: lint, types, unit tests.
- `npm run test:db`: row-level security and triggers against the local database.
- `npx next build && npx next start -p 3112`, then `npm run db:seed-users && npm run e2e:admin`: the admin in real Chrome at 1440 and 390 px.
- `npm run e2e:requests`: phase 2, from the public forms to the inbox and the replies. `db:seed-users` also clears the request rate limit, which every local test shares (they all come from 127.0.0.1).
- `npm run e2e:quotes`: phase 3, from a configurator request to a quote, a new version, the order, the deposit, cash on delivery, a stale save from a second person and a manager's discount.
- `npm run e2e:paylinks`: the quote PDF and card payment links. Build and serve with test values, never real keys: `CMI_CLIENT_ID=600000001 CMI_STORE_KEY=e2e-store-key CMI_GATEWAY_URL=https://testpayment.cmi.co.ma/fim/est3Dgate`. CMI is never called: the test signs CMI's callback itself.
- `npm run e2e:clientlink`: the client's page, accepting a quote on it, a step showing up within a minute, the card button, and an expired link. Same build as for e2e:paylinks.
- `npm run e2e:production`: ticking workshop steps on the order page, the order moving by itself, a photo uploaded, shown and hidden on the client's page, and the board (late in red, moving a card). Needs local Storage on (`supabase/config.toml`).
- `npm run e2e:deliveries`: a ready order planned in two trips, a courier trip cancelled and planned again, the deliveries and home pages, "En route", an arrival photo, a finger signature, the delivery note PDF, the courier's cash held, and the client's page following (no address, no driver, no signature).
- `npm run e2e:visits`: a measure visit booked from a request, refused when the same person is already booked, moved, done with two sizes (one refused until complete) and a photo of the wall; the quote starting from those sizes; a missed showroom appointment; one booked from the client's card and cancelled; the calendar (today, tomorrow, by person, other weeks) and the home page.
- `npm run e2e:stock`: a supplier and two materials added by the manager (a duplicate match refused, the glass flagged under its minimum on the home page); staff receiving and counting from the phone without seeing cost prices; a quote accepted that reserves the mirror's glass and frame; screws added by hand; the cut step using them; cost and margin for the manager.
- `npm run check:secrets` after a build: fails if a server key reached the browser files.

## Supabase projects (owner)
Create two projects in the EU region: `interya-test` and `interya-live`. In each:
- Authentication, Sign In / Providers: turn off "Allow new users to sign up".
- Authentication, Multi-factor: enable TOTP.
- Authentication, Policies: minimum password length 10.
- Authentication, URL configuration: Site URL = the site's address for that project (the preview address for test, the live domain for live). Add `<site>/admin/auth/confirm` to the redirect URLs.
- Authentication, Emails, Templates: paste `supabase/templates/invite.html` and `recovery.html`. Optional: the "forgotten password" link also works with Supabase's standard e-mail (`/admin/auth/reset`, CON-459); ours is in French and survives mail scanners that open links.
- Authentication, Emails, SMTP: use Resend's SMTP once the domain is verified. It carries the "forgotten password" e-mail only; Supabase's own sender only reaches the project's team. Invitations do not use it: the site sends them itself with `RESEND_API_KEY` and `EMAIL_FROM`, and always shows the link to copy.
- Apply migrations: `npx supabase link --project-ref <ref>` then `npx supabase db push`.
- Upgrade the live project to Pro before launch (no pausing, daily backups).

## Vercel environment variables
Set per environment (Production uses the live project; Preview and Development use the test project):
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`, and when ready `RESEND_API_KEY`, `EMAIL_FROM`.
Card payment (CMI), once the bank opens the merchant account: `CMI_CLIENT_ID`, `CMI_STORE_KEY`, and `CMI_GATEWAY_URL` (CMI's test gateway on Preview, its live gateway on Production; only `*.cmi.co.ma` addresses are accepted). In CMI's merchant back office, the callback address is `https://<site>/api/cmi/callback`.
Site analytics (PostHog, EU), when wanted: `NEXT_PUBLIC_POSTHOG_KEY` (the project key, starts with `phc_`) switches on counting on the public site; `POSTHOG_PERSONAL_KEY` (a personal key with query read access, `phx_`) and `POSTHOG_PROJECT_ID` let the dashboard read it. `NEXT_PUBLIC_POSTHOG_HOST` and `POSTHOG_API_HOST` default to PostHog's EU addresses.
Automations (alerts, quote follow-ups, weekly summary): `CRON_SECRET`, a random string of 32 characters or more (`openssl rand -hex 32`). Without it `/api/cron` answers 503 and nothing runs. In GitHub, Settings, Secrets and variables, Actions, add the repository secrets `CRON_URL` (`https://<site>/api/cron`) and `CRON_SECRET` (the same value): the workflow (`.github/workflows/cron.yml`) then calls the site four times an hour, since GitHub skips many scheduled runs; a repeated run sends nothing twice. It does so only while the repository is public (free); once it is private the scheduled runs skip themselves, and the site must be woken from outside: a free cron-job.org job calling `CRON_URL` every hour with the header `Authorization: Bearer <CRON_SECRET>`. Set that up before making the repository private. The database can wake the site itself every 15 minutes with a one-time ticket, no secret needed; it is built but not started: `runbooks/cron.md`. Vercel's daily cron is a backup. Each run also deletes uploads that nothing points to, once they are a day old: photos and signatures whose save never finished, and visitors' files from a request that was never sent (`orphan_files` in the database, `lib/storage/orphans.ts`; buckets `work`, `request-files` and `receipts` only). The cron's answer reports the count as `orphanFiles`.
WhatsApp (Meta Cloud API), when wanted: `WHATSAPP_TOKEN` (a permanent system-user token), `WHATSAPP_PHONE_ID` (the business phone number id), `WHATSAPP_APP_SECRET` (the app's secret, which checks Meta's signature on each webhook) and `WHATSAPP_VERIFY_TOKEN` (any random string, also typed in Meta's webhook settings). In Meta, set the webhook URL to `https://<site>/api/whatsapp` and subscribe to `messages`. Without these, `/api/whatsapp` answers 403/401 and every WhatsApp feature stays hidden; the one-tap buttons work as before.
Error reports (Sentry): `NEXT_PUBLIC_SENTRY_DSN` (Sentry, the project, Settings, Client Keys) switches reporting on, in the browser and on the server; without it nothing is sent. For readable stack traces, also set `SENTRY_AUTH_TOKEN` (an organization token with `project:releases` and `org:read`), `SENTRY_ORG` and `SENTRY_PROJECT` (the slugs in the project's address): the build then uploads source maps to Sentry and deletes them from the deploy, and each error carries the commit it came from. Without the token the build skips that step. What is sent is scrubbed first: no cookies, form bodies, query strings, local variables, e-mails, phone numbers or the secret in a `/suivi/` or `/payer/` link (`lib/observability/`, CON-105).
Keys go in Vercel only: never in the repository, the database, or a chat.

## First manager
On your own machine, with the live project's keys in your shell:
`NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… SITE_URL=https://… node scripts/db/create-manager.mjs <email> "<name>"`
Open the printed link within 24 h, choose a password, then set up the authenticator app. After that, invite the team from Réglages, Équipe.

## Requests (phase 2)
- With the database keys set, the contact form and the 3D configurator store real requests; without them the forms still write an e-mail, as before.
- With `RESEND_API_KEY` and `EMAIL_FROM` set, each request e-mails the atelier (the address in Réglages) and confirms to the client. Until the domain is verified in Resend, only the Resend account's own address receives mail: the inbox works without it.
- The admin never stores visitors' IP addresses, only a keyed hash for the limit of 5 requests an hour.

## Client link (phase 4)
- Every quote's thread (a request and its quotes and order) gets a private page at `/suivi/<64 characters>`. The quote message carries it; the quote and order pages show it, with a WhatsApp button on the order.
- The client sees the steps with their dates, the quote with a button to accept it, what is paid and what is left, the mirror's drawing, and WhatsApp and call buttons. No staff names, no internal notes, no cancel reasons, first name only. It reloads every minute while open.
- Accepting on the page makes the order at once and e-mails the atelier. With CMI on, a "pay by card" button opens a payment link for the deposit still due, then the balance.
- With e-mail on, the client gets an e-mail at each stage they wait for (confirmed, in production, ready, on its way, delivered), if they gave an address.
- The page stops 90 days after delivery. The manager can extend it by 90 days, or replace the link (the old one stops at once).

## Workshop (phase 5a)
- Each mirror of an order gets its workshop steps from its design: cutting, frame (not for a frameless mirror), glass, LED (only with LED), anti-fog (only with it), check, packing. The team can add or drop steps per mirror; a done step stays.
- Staff tick steps on the order page. The first tick puts the order in production, the last makes it ready, unticking one of a ready order puts it back; each move e-mails the client like a hand-made change.
- "Atelier" (next to Commandes and Devis) is the board: to start, in production, ready, on hold. Oldest promised date first; a card turns red once its promised date has passed while still in the workshop.
- Photos are taken on the phone, made 1600 px JPEG on the phone, and sent straight to a private Supabase Storage bucket `work` through a one-time link. They show on the client's page unless hidden. Only our server makes short-lived (1 hour) links to them.
- On the live project, Storage must be on; the production migration makes the `work` bucket.

## Deliveries (phase 5b)
- An order leaves in one or more trips, planned from its page ("Livraison", "Prévoir"): our van (day, morning, afternoon or evening, who goes, with fitting or not) or a courier (name, tracking number and page, its price, the cash it collects). A big order can go in two trips; each mirror is in one trip at a time.
- "En route" (van) or "Remis au coursier" moves the order to "En livraison"; it becomes "Livrée" once every mirror has arrived. Cancelling the only trip on its way puts the order back. Each move e-mails the client.
- On arrival the client can sign with a finger on the phone; the signature stays in the private bucket and is never shown on the client's page. Arrival photos join the order's photos and the client sees them.
- A courier's cash on delivery is recorded as "held by the courier" when the parcel arrives, until "Le coursier a payé".
- Each trip has a delivery note PDF (bon de livraison) to print and tape to the parcel: client, phone, address, contents, amount to collect, and a box to sign.
- "Livraisons" (next to Atelier) lists ready orders with no trip, then late, today, tomorrow, this week, later, undated and with a courier, filtered by van, courier, driver or courier name. The home page shows today's and tomorrow's trips. The client's page shows each trip with the city only and a button to the courier's tracking page.

## Visits and the calendar (phase 5c)
- A request's page has "Rendez-vous": a measure visit at the client's (date, hour, length, address, who goes) or a showroom appointment. A client's card books showroom appointments only: a measure visit belongs to a request.
- The same person can't be booked twice at the same time; the refusal says when they are busy.
- Each booking has "Confirmer sur WhatsApp" with the message already written (day, hour, address or the showroom). When the client gave an e-mail and e-mails are on, the confirmation and any new time also go by e-mail.
- Once the visit has begun (or is less than 12 hours away): "Mesures prises" takes each wall's width and height in centimetres, plus what to know for the quote; "Photo du mur" adds photos (private, never on the client's page); "Client absent" notes a missed visit. A done visit's sizes can still be completed.
- "Faire un devis" on a request with no configurator design starts from the last visit's sizes: one line per wall, price to set.
- Every booking, new time, visit done, absence and cancellation shows in the request's history.
- "Agenda" (from the home page or Livraisons) shows the week day by day: deliveries, fittings, courier hand-overs, measure visits and showroom appointments, filtered by person. The home page lists today's visits and appointments.

## Stock (phase 6a)
- Commandes, Stock: the manager adds each material with its type, unit, purchase price, minimum and what is on the shelf today. Glass, frame profiles and mounts also get a variant (clear, brass, wall…): that is how a mirror from the configurator finds its material, so only one material in use can have each type and variant.
- Accepting a quote (by the team or on the client's link) reserves what the order's mirrors use: glass with cutting waste, frame profile, LED strip and driver, anti-fog pad, mount, box. Items measured on site are added by hand from the order's "Matériaux" card.
- Ticking "Découpe" takes the reserved materials off the shelf; unticking puts them back. Cancelling an order releases what it still held.
- Anyone in the team can receive goods, correct with a reason, or count. Purchase prices, material cost and margin are for the manager only.
- Below its minimum, a material shows on the home page under "Stock bas".

## Dashboard and analytics (phase 8)
- Managers only: Accueil, Tableau de bord. Money, the path from request to delivery, reply and delivery times, what sells, where clients come from, the team's replies, stock and margin, for this week, month, year or chosen dates, compared with the period before. Six figures stay on top, each opening the list behind it; four tabs (Ventes, Ce qui se vend, Délais, Stock) hold the rest, and each tab exports to CSV for Excel. Money left to collect and late orders are as of today, so they show no change.
- With the three PostHog keys set, the site counts visits, sources, pages and configurator use without cookies or stored ids, and the privacy page names PostHog. The client link, payment pages and the admin send nothing. The dashboard's Ventes tab then has a "Sur le site" section with the site's own funnel, sources and pages.

## Automations (phase 9a)
- Managers: Réglages, Automatisations. Each job has a switch and a timing: requests unanswered after N hours, quote follow-up after N days, late orders each morning, balance due N days after delivery, the Monday summary of last week, and the confirmation e-mail to new clients. "Lancer maintenant" runs it at once.
- Needs `CRON_SECRET` (and the two GitHub secrets) plus `RESEND_API_KEY` and `EMAIL_FROM`. Alerts go to the atelier's address in Réglages; follow-ups go to the client, in their language, with their link, and show in the request's history.
- Each thing is sent once: a ledger records it before sending, and a failed send is retried the next hour. Requests older than 7 days and quotes older than 30 days are never chased, so switching mail on late sends no flood.
- Quotes due a follow-up whose client has no e-mail (or while mail is off) show on the home page under "Devis à relancer", for WhatsApp.

## WhatsApp (phase 9c)
- Free by default. The client writes first: after a request, the site's "Suivre sur WhatsApp" button opens WhatsApp with their request number ready to send. For 24 hours after the client's last message, messages go on WhatsApp by themselves and cost nothing: the confirmation (with their link once a quote exists), stage updates, the quote follow-up, the review request, and the team's replies typed on the request page.
- After 24 hours: e-mail, or the one-tap WhatsApp button, as before.
- Réglages, Automatisations, "Modèles WhatsApp payants" (off): turn it on only after Meta approved the templates `order_update`, `quote_followup` and `review_request` (category utility). Messages outside the 24 hours then go as templates, at a few cents each.
- What the client writes is stored once, in the request's history under their name; it never counts as the atelier's answer. A number the atelier does not know becomes a request with source WhatsApp. The client's link is only ever sent to the phone on their card.
- If the atelier's current WhatsApp number is moved to the Cloud API, check in Meta whether it can stay in the WhatsApp Business app at the same time ("coexistence") before switching.

## Phone alerts (phase 9d)

Switched off until two keys are in Vercel. Without them the bell page says alerts aren't on yet, and e-mails carry on as before.

1. On your own computer, once: `npx web-push generate-vapid-keys`. It prints a public and a private key.
2. In Vercel (Production and Preview), add `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`, then redeploy. Keep the private key nowhere else. `VAPID_SUBJECT` is optional (defaults to the site address).
3. Each person opens Interya on their phone, taps the bell at the top, then "Activer sur cet appareil", and allows notifications.
   - On iPhone (iOS 16.4 or later), first add the admin to the home screen from Safari (Partager, "Sur l'écran d'accueil"), open it from there, then tap the bell.
4. Each person ticks what they want to receive. Staff start with new requests, WhatsApp messages, new reviews and the morning brief; the manager starts with everything.
5. The morning brief has its own row in Réglages, Automatisations (switch and hour, 8:00 by default).

Lock-screen alerts never show a client's phone number or e-mail, only a first name, a city and the request or order number.

## How access works
- Staff log in with e-mail and password. The manager also enters a 6-digit code from an authenticator app; the database itself refuses manager changes until that code is entered, so a stolen password alone opens nothing.
- Cutting someone's access in Équipe takes effect on their next page and blocks their login.
- Every change to the business facts and the team is recorded in the `activity` table by the database.
