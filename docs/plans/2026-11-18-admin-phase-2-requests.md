# Admin phase 2: requests (#20)

Spec: `docs/specs/2026-11-18-admin-panel-design.md`, build order step 2.
Goal: a request sent from the public site lands in the admin, and the team
answers it on WhatsApp, by phone or by e-mail, with every step in the history.

## What is built

**Public site**
- The contact form and the 3D configurator send real requests through one
  server action (`app/actions/request.ts`). The configurator's button first
  opens the contact fields under the summary, then sends the design.
- Fields: name, phone, e-mail (one of the two required), city, consent
  (law 09-08, linked to the privacy page). Errors sit under each field, focus
  goes to the first one to fix, and after sending, focus goes to the thank-you
  heading with the request number.
- Robots: a hidden honeypot field and a minimum time the form must be open
  (2.5 s). A robot is told it worked; nothing is stored.
- Five requests an hour per address. Only a keyed hash of the IP is stored.
- No database on the deployment (today's live site), or a failure: the form
  writes the e-mail for the visitor, as it always did.

**Database** (`supabase/migrations/20261119000001_requests.sql`)
- `clients` (one per phone, in E.164; by e-mail when there is no phone),
  `requests` (`D-2026-0001`, a counter row per year), `request_events` (the
  timeline), `rate_limits`, and the `request_list` view for the inbox.
- `submit_request()` does everything in one transaction: rate limit, match or
  create the client, flag a duplicate (same client within 7 days), number and
  store the request. Only our server can call it (service role).
- A blocked client's request goes straight to "Indésirables", with no alert.
- Triggers: the first WhatsApp, call or e-mail sets `first_reply_at` and moves
  the request from "Nouvelle" to "Attend le client"; status and assignment
  changes write themselves into the timeline; everything goes into `activity`.
- Row-level security: the team (`is_team()`: staff, or a manager past the
  two-step login) reads and answers; visitors read nothing. Column grants: the
  team changes only status and assignment, never a request's content, number
  or history; a timeline entry is always signed by its author (`actor` has no
  grant and defaults to `auth.uid()`).

**Admin**
- Demandes: tabs (À traiter, Nouvelles, Attendent le client, Devis envoyé,
  Perdues, Indésirables), origin and person filters, one search box (name,
  number, e-mail, phone typed as 06…). Newest first. The nav shows how many
  requests have no reply yet.
- A request: the three reply buttons. WhatsApp opens the client's chat with
  the message written and logs the reply; Appeler dials and opens the call
  form (no answer, call back with a time, price given, other, plus a note);
  E-mail sends through Resend from the admin when it is set up, and otherwise
  opens the mail app with the message written. Also: the configurator design
  drawn at its real proportions (no 3D in the admin) with its sizes and a link
  to open it in 3D, the message, the client, status and who handles it,
  internal notes, and the full history.
- Two people at once: a status save made on an out-of-date page is refused
  and names the person who changed it; the page then shows their choice.
- Clients: list and search; a card with the client's requests, an editable
  sheet (version-checked), and block / unblock.
- Today: requests without a reply, longest-waiting first (red after 24 h),
  and the calls to return.
- E-mails after each request (when Resend is set up): an alert to the
  atelier, and a confirmation to the client if they gave an e-mail. Both are
  logged in `integration_events`; a failure never reaches the visitor.

## Choices that differ from the spec, and why
- **The design's picture** is drawn from the saved design (an SVG at its real
  proportions), not a screenshot uploaded by the visitor. Storage stays off
  until phase 10 (files, #23), and an anonymous upload path is an abuse risk
  we don't need yet. The design itself is frozen with its format version.
- **Turnstile** waits for its keys; until then the honeypot, the time check
  and the rate limit stop robots.
- **Templates** are fixed in `lib/requests/templates.ts` (French and
  English). Editing them in Réglages comes with the automations (phase 9).
- **Merging duplicates**: phase 2 flags them and links the two; a merge
  button comes with quotes, when there is more to merge.
- **Timeline**: replies, calls and notes have their own `request_events`
  table, readable by the team; `activity` stays the manager's raw audit trail.

## Tests
- `tests/db/requests.test.ts`: numbering, client matching, duplicates,
  e-mail-only clients, blocked clients, the rate limit, who can call
  `submit_request`, the manager's password alone, replies and their status
  change, signed timeline entries, column rights, client versions.
- Unit: form parsing, robots, templates and HTML escaping, waiting times,
  search filters, the design picture, Casablanca time for call backs, the
  alert e-mails with a fake sender.
- Browser (`npm run e2e:requests`, 1440 and 390): contact form errors and
  consent, sending, the configurator's request, Today, the badge, the inbox,
  search by phone, the design, WhatsApp, a call back, a note, a stale status
  save from a second person, the client card, blocking, and the next request
  going to spam. `e2e:keyboard` covers the contact form by keyboard, with and
  without a database.
