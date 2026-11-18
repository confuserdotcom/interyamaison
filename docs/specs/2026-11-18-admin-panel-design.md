# Admin panel: from request to delivery

Status: draft for review, 2026-11-18. Covers #17, #20, #21, #22, #24 and part
of #26. Built in phases, one PR (or a few) per phase, each shippable on its own.

## Why

Today a request arrives by email form, WhatsApp or phone and lives in
someone's head. Nothing says who replied, what was quoted, what was paid,
or where the mirror is. The admin is one place where every request becomes
a quote, an order, a production run and a delivery, and the client follows
it all on a private link, like an order page on Taobao.

## Decisions already taken

- **Stack:** Next.js on Vercel, Supabase (Postgres, storage, auth, EU
  region), Resend for email. No third-party CMS: the admin is our own, at
  `/admin` on the same site.
- **Phone first.** Every screen works one-handed on a phone; the desk
  screen is the same pages, wider.
- **Replies on three channels:** WhatsApp, phone and email. The admin offers
  all three on every request and logs each one.
- **Delivery:** Oujda and nearby with the atelier's own van and fitters;
  other cities by courier (Amana, CTM or similar).
- **Users:** the manager plus one or two staff.
- **Every outside service behind one module** in `lib/integrations/`
  (supabase, email, whatsapp, ai, analytics, vercel). Keys only in Vercel
  env, never in the database or the admin.
- **Outside the admin on purpose:** API keys, billing of each service, the
  database structure, the site's design and new features.

## Roles

| | Manager | Staff |
|---|---|---|
| Requests, replies, notes | yes | yes |
| Quotes: write and send | yes | yes, at catalogue prices; discounts need the manager |
| Agreed price, discounts, refunds | yes | no |
| Payments: record received | yes | yes |
| Production steps, deliveries | yes | yes |
| Products, prices, business facts, templates, automations | yes | no |
| Users, roles, deleting anything | yes | no |
| Reports and money totals | yes | own work only |

Everything anyone does goes into the history with their name and the time.

## The record: one thread from request to done

```
Request → (Measure visit) → Quote → Order → Production → Delivery / Installation → Done
                                   ↘ Lost / Cancelled        ↘ After-sales
```

Statuses the client sees: received, quoted, confirmed, in production, ready,
out for delivery / with the courier, delivered. Internal-only statuses: lost,
cancelled, waiting for client, on hold.

## Features

### 1. Home ("Today")

- New requests not yet answered, oldest first, with how long they've waited.
- Deliveries and installations today and tomorrow.
- Orders late against their promised date (red).
- Money to collect: balances due, cash still held by couriers.
- Measure visits and showroom appointments today.

### 2. Requests inbox (#20)

- One list for configurator designs, contact messages and pro quotes (#22),
  each with its source.
- Filters: new, waiting for client, quoted, lost; by source; by staff; search
  by name, phone or request number.
- Request page: client, date, status, the 3D design (picture + exact sizes +
  options), uploaded files (#23), the message.
- **Reply buttons:**
  - **WhatsApp:** opens WhatsApp to the client's number with a message
    written from a template. Logged as "replied on WhatsApp".
  - **Call:** dials. Afterwards a quick form: no answer, call back (with a
    reminder time), quote given, other, plus a note.
  - **Email:** written and sent from the admin through Resend, from the
    atelier's address; replies land in the atelier's normal inbox.
- Assign to a staff member. Internal notes. Mark spam; block a number.
- "No reply yet" means none of the three buttons has been used.

### 3. Clients (light CRM)

- One card per client, matched by phone number: all their requests, orders,
  payments and notes.
- Tag as private client or professional (B2B, #22): business type, ICE if
  given, payment terms (e.g. cheque, 30 days).
- Repeat-client flag; a client's own language preference (FR, later AR).

### 4. Measure visit (proposed)

For made-to-measure work the atelier often has to see the wall first.
- Book a visit from a request: date, slot, address, who goes.
- After the visit: real measurements and photos of the wall, attached to the
  request; the quote starts from them.

### 5. Quotes

- Lines: items (from the catalogue or from the configurator design), sizes,
  options, quantity, unit price; delivery or installation fee; lead time;
  validity date.
- **Suggested price (proposed):** the manager sets price rules (per m² of
  glass, per frame metre, per option); the admin suggests a price for a
  configurator design, which the person quoting can adjust.
- PDF quote in the atelier's look, sent by WhatsApp (file to share) or email.
- Versions: a new quote keeps the old one visible.
- Client accepts: a button on their private link, or staff mark it accepted
  after a call. It becomes an order.

### 6. Orders and payments

- Agreed price frozen at acceptance; only the manager can change it, with a
  reason that goes in the history.
- Deposit and balance: amount, method (transfer, cash, card terminal at
  installation, cheque, courier cash on delivery, later CMI online), date,
  who recorded it. Optional photo of the transfer receipt or cheque.
- **Courier cash on delivery (proposed):** the courier collects, then pays
  the atelier later. The admin tracks "held by courier" until it arrives.
- Balance reminders: a ready-written WhatsApp message and an optional email.
- Cancel an order: reason, and what happens to the deposit (kept, refunded,
  credit), manager only.

### 7. Production

- Steps per order: cutting, frame, glass, LED, anti-fog, check, packing.
  Steps depend on the options ordered (no LED step without LED).
- Staff tick steps on their phone; each tick updates the client's link.
- Optional workshop photo at any step, shown to the client.
- Board view: one column per stage, cards move along; red past the promised
  date.

### 8. Deliveries and installation

- **Oujda (own van):** date, time slot, address, who goes, delivery only or
  with installation. "On the way" tap (client notified), photo on arrival,
  "delivered" with the time. Optional client signature on the phone screen
  (proposed).
- **Other cities (courier):** courier name, tracking number, date handed
  over, fee, cash-on-delivery amount. The client gets the courier's own
  tracking page. Staff mark "received by client".
- **Delivery note PDF (proposed):** a bon de livraison to print and tape to
  the package: order number, client, phone, city, contents, amount to
  collect.
- Deliveries page: today, this week, late, by courier, by fitter.
- Calendar view of deliveries, installations, measure visits and showroom
  appointments together.

### 9. The client's private link (#21)

- No account. A long, unguessable link; not indexed; stops working 90 days
  after delivery (manager can extend).
- A timeline of stages with dates, the 3D design, the quote (accept button),
  what's paid and what's left, delivery details and tracking, workshop and
  delivery photos.
- WhatsApp and call buttons to the atelier.
- Shows only what that client needs: no staff names, no internal notes, the
  address shown only as the city and street.
- Same data as the admin, so it changes the moment staff tap a step.

### 10. After-sales (proposed)

- Open a case from a delivered order: broken glass, LED not working,
  installation problem. Photos, status, resolution, cost.
- Warranty end date per order, from the delivery date.

### 11. Notifications

- To the atelier: new request (email, and a phone notification once the
  admin is installed on the home screen as a web app), request unanswered
  for 24 h, order late, balance due.
- To the client: email at each stage they'd care about, if they gave an
  email; for WhatsApp, staff get the written message ready to send in one
  tap. Fully automatic WhatsApp needs Meta's paid Cloud API: later, if asked.
- Each user chooses which alerts they get.

### 12. Automations (part of #26)

Each one has an on/off switch and its timing in Settings.
- Automatic reply to every request (email).
- Alert after 24 h with no reply.
- Follow-up when a quote gets no answer after N days.
- Review request N days after delivery; reviews land in the admin to approve
  before they appear on the site (#29).
- Weekly summary to the manager: requests, quotes, orders, money in, most
  popular designs.
- Later: AI draft of each quote reply (#25 family).

### 13. Catalogue and content (#18, #24, later phase)

- Products and categories: photos, sizes, options, price or "on quote",
  publish switch, order on the page.
- Configurator options: switch a shape, frame or finish off when it can't be
  made (e.g. out of stock), without a redeploy.
- Our work gallery (#28): pick delivery photos (with the client's consent)
  to publish.
- Journal (#15): write, edit, mark reviewed, publish.
- Reviews (#29): approve, hide, reply.
- AI photo studio (#25): later.

### 14. Settings

- Business facts: hours, closures and holidays (shown on the site and used
  for lead times), address, phone numbers, WhatsApp number, email.
- Payment terms, delivery prices by zone or city, lead times.
- Templates: WhatsApp messages and emails, editable, with placeholders
  ({name}, {order}, {link}).
- Automations on/off and timing.
- Users: invite, role, remove; sign out a lost phone.

### 15. Reports

- Requests per week and per source; how many became orders.
- Money: quoted, confirmed, received, still to collect.
- Late orders and average time from order to delivery.
- Most requested shapes, sizes and options.
- CSV export for the accountant.

### 16. Security, privacy and safety

- Login by email link or password, two-step login for the manager.
- Row-level security in Supabase: visitors read only published content;
  the private link reads only its own order through a server route; files
  open through links that expire.
- History of every change (who, what, when, before and after).
- Morocco's law 09-08 on personal data (CNDP): consent box on every form,
  a privacy notice (#34), and a way to export or delete a client's data on
  request.
- Daily database backups (Supabase Pro includes them).
- Spam protection on public forms; rate limits on the private link.

## Data (first sketch)

`profiles` (users and roles), `clients`, `requests`, `files`, `activity`
(every reply, call note, status change, edit), `quotes`, `quote_lines`,
`orders`, `payments`, `production_steps`, `deliveries`, `appointments`
(measure visits and showroom), `after_sales`, `products`, `categories`,
`articles`, `reviews`, `settings`, `templates`, `tracking_links`.

## Build order

1. **Foundation (#17):** Supabase project, schema and row-level security,
   login, roles, history, settings with business facts.
2. **Requests (#20):** public forms write real requests; inbox, request page,
   three reply buttons, clients; new-request alert; automatic reply.
3. **Quotes, orders, payments:** quote builder and PDF, accept, order,
   payments, cancellations.
4. **Client link (#21):** timeline page, stage emails, accept button.
5. **Production and deliveries:** steps, board, deliveries page, courier
   tracking, delivery note, photos, calendar.
6. **Automations and notifications (#26 part):** 24 h alert, quote
   follow-up, review request, weekly summary, web-app phone notifications.
7. **Pro form and cutting files (#22, #23)** feeding the same inbox.
8. **Catalogue and content (#18, #24):** products, configurator options,
   gallery, journal, reviews.
9. **Later:** measure visits, after-sales, reports, suggested prices, AI
   (#25), Arabic admin.

## Testing

- Pure logic (status rules, price rules, permissions, link expiry) in
  `lib/` with Vitest.
- Row-level security tested against a local Supabase: a staff user can't
  change prices, the private link can't read another order.
- Real-input browser tests at 1440 and 390 for each phase: create a
  request, reply, quote, accept, tick steps, deliver, and watch the client's
  link change. Run locally and on the live site.

## Out of scope for now

Online card payment (CMI), automatic WhatsApp sending, automatic courier
status (no open API from Amana or CTM as far as we know; revisit if they
move to a courier with an API), a live map of the van, stock of materials,
invoices (need the company's ICE and legal details), a client account area.

## Needed before building

- Supabase and Resend accounts (keys in Vercel only).
- The atelier's WhatsApp number and sending email address.
- Delivery prices by city, lead times, payment terms.
- Names and emails of the manager and staff.
- For phase 8: their real product list.
