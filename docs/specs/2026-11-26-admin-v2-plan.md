# Admin v2: one back office for the atelier

Status: draft, 2026-11-26. Branch `feat/admin-v2` (worktree `site-admin-v2`), off `feat/atelier-shop` at 819d7af.
Builds on `2026-11-18-admin-panel-design.md` (the record, engineering rules) and replaces
`2026-11-18-admin-design.md` (the look) once `docs/ADMIN-DESIGN.md` is written.

Decisions are numbered D1, D2, … and never renumbered. Reviews add to the list.

## 1. Where we start

### 1.1 What exists

24 migrations, 35 admin screens, 2 roles (`manager`, `staff`), manager login needs a TOTP code (aal2).
Every server action calls `requireTeam`, `requireStaff` or `requireManager` itself; rows carry a
`version`; history is written by triggers (`log_activity`); money is integer centimes; numbers come
from `doc_counters`. Built: requests, quotes (PDF, versions), orders and payments, CMI pay links
(off), client private link, production steps, deliveries (own van and courier, delivery note PDF),
measure visits, stock (materials, reservations, use on cut, counts), suppliers and purchase orders,
practice data (`mark_demo` / `purge_demo`), dashboard, 7 automations on an hourly runner, reviews,
WhatsApp (one-tap and Cloud API, off), phone push, and the shop (products, checkout orders, leads,
shop reviews).

Not built: invoices and credit notes, CSV import, any export but the dashboard CSV, after-sales,
roles beyond two, global search, onboarding, a rule builder, campaigns, a file store per client.

### 1.2 Two pipelines

| | Shop | Atelier |
|---|---|---|
| Comes in as | web checkout (`shop_orders`), photo/contact/abandoned/assistant (`leads`) | configurator, contact and pro forms, WhatsApp, phone, showroom (`requests`) |
| Client | name and phone copied on the row, no `clients` link | `clients`, matched by phone |
| Lines | `lines jsonb` | `order_items` rows |
| Status | `shop_order_status` (7) | `order_status` with guard function |
| Payments | `paid` integer on the row | `payments` rows, methods, courier cash |
| Production, stock, delivery, client link | none | all |
| Reviews | `shop_reviews` typed by staff | `reviews` from the private link |
| Admin | `/admin/commandes`, `/admin/demandes`, `/admin/produits`, `/admin/boutique` | everything else |

A web order for a neon today never reaches production, stock or a delivery, and its client is
invisible from the client card.

**D1. One pipeline.** (Owner's choice, 2026-11-26.) Checkout writes a client (matched by phone) and an
`orders` row with `source = 'web'` and `order_items` from the priced lines, through one database
function. Leads become `requests` with their kind as the source. `shop_reviews` rows move into
`reviews` with `origin = 'manual'`. `shop_orders` stays as the raw checkout log (read-only, linked by
`orders.shop_order_id`); existing rows are backfilled by the migration. `/admin/commandes` and
`/admin/demandes` redirect to the unified lists filtered by source. Why: one list of work, one
production/stock/delivery/invoice path, one client history; two pipelines would need every new
module (invoices, after-sales, reports, import) built twice.

### 1.3 Routes and roles today

| Route | Manager | Staff |
|---|---|---|
| `/admin` Aujourd'hui | all panels, money | panels, no money |
| `/admin/calendar` | read | read |
| `/admin/dashboard`, `/dashboard/export` | yes | no |
| `/admin/requests`, `[number]` | all | all |
| `/admin/quotes`, `[number]`, `pdf` | all, discounts | write at catalogue price |
| `/admin/orders`, `[number]` | all, change price, cancel, margin | payments, steps, delivery |
| `/admin/production` | yes | yes |
| `/admin/deliveries`, `[id]/bon` | yes | yes |
| `/admin/stock`, `[id]`, `new`, `inventaire`, `suppliers` | edit materials | move, count |
| `/admin/stock/commandes`, `new`, `[number]`, `pdf` | write, send, receive | read, receive |
| `/admin/commandes`, `/admin/demandes` (shop) | yes | yes |
| `/admin/produits`, `[slug]`, `studio` | yes, approve sheet | edit products |
| `/admin/boutique` (shop settings) | yes | no |
| `/admin/clients`, `[id]` | yes | yes |
| `/admin/reviews` | moderate | read |
| `/admin/notifications` | yes | yes |
| `/admin/settings/*` (facts, automations, demo, services, users) | yes | no |
| `/admin/login`, `forgot`, `password`, `mfa`, `mfa/setup`, `auth/confirm` | public | public |

### 1.4 Pain points (browser pass at 1440×900 and 390×844, dev root account, local data)

1. **Nothing is paged.** Production is 34,586 px tall (273 cards), users 244 rows, deliveries 8,418 px,
   stock 8,383 px, home 3,231 px. Phones scroll forever; desk loads everything.
2. **Desk wastes the desk.** Lists are phone cards in a 1,200 px column at 1440: no columns, no
   sorting, no bulk actions, about 260 px empty on the right. The old spec promised tables from
   900 px; they were never built.
3. **Navigation hides work.** Quotes, production, deliveries and stock sit as tabs inside
   "Commandes"; orders then has a second tab row for filters. The shop is a sixth nav item with its
   own orders and requests.
4. **No global search.** Each list has its own box; a phone number can't be looked up across
   clients, orders and requests at once.
5. **Small targets** under 44 px: suppliers 77, reviews 14, product form 12, dashboard 9,
   automations 9, deliveries 7, request page 7, shop settings 7, home 6 (desk) / 2 (phone).
6. **Titles don't say where you are:** every settings page has the h1 "Réglages".
7. **Console:** React key warning in the stock `Field` component (`/admin/stock/[id]`, `/admin/stock/new`).
8. **No way in for a new business:** no setup steps, no import, empty screens don't say what to do.
9. **Money stops at payments:** no invoice, no credit note, nothing for the accountant but one CSV.
10. **Ages read oddly** on test data ("9253 j"): fine for real data, but the home list needs a cap
    and "older than 30 days" grouping.

Order detail on the phone works well (clear money block, one primary action, sticky bar): keep it.

## 2. Daily jobs

Each job is an e2e test at 1440 and 390 (section 9).

1. **New lead to delivered.** WhatsApp message or web form → request (client matched by phone) →
   reply logged → measure visit → quote → client accepts on the private link → deposit recorded
   (deposit invoice issued) → work order → steps ticked on the phone with photos → ready → delivery
   booked on a route → proof of delivery photo/signature → balance paid (invoice) → review request.
2. **Quote to order.** Draft from catalogue or configurator → stock check → send PDF by WhatsApp or
   email → follow-up after 3 days (rule) → accept → order with frozen price → materials reserved.
3. **Production run.** Artisan opens "Mon travail" on the phone → next step of each piece → start/stop
   time → tick → QC step by someone else → finished photo → order "prête".
4. **Stock reorder.** Material falls under its reorder point (on cut or count) → rule drafts a purchase
   order per supplier → manager sends it → goods received (partial allowed) → cost per unit updated
   (weighted average).
5. **Delivery day.** Planner groups the day's deliveries by city into a route, orders the stops,
   assigns van and fitters → driver's phone shows stops in order, call/WhatsApp/maps buttons → "en
   route" → photo + name/signature → cash collected recorded.
6. **After-sales ticket.** Client reports breakage on WhatsApp → ticket from the order (warranty
   checked from delivery date) → photos → repair work order or replacement → closed with cost.
7. **Month-end with the accountant.** Accountant (read-only role, MFA) opens invoices and credit notes
   for the month, payments by method, unpaid list, stock value → export CSV + ZIP of PDFs.

## 3. Module map and phases

**D3. Core first, then review.** (Owner's choice.) Phase A ships and is reviewed by the owner before
B starts. One commit per sub-phase.

| Phase | Module | Replaces today | Depth |
|---|---|---|---|
| A0 | Admin design system, new shell (grouped sidebar, desk tables, paging, dark theme), Cmd+K | — | full |
| A1 | Five roles and the permission matrix | — | full |
| A2 | One pipeline (D1) | two lists | full |
| A3 | Onboarding wizard, checklist, practice mode, empty states | — | full |
| A4 | Import (6 presets + own sheet), undo, opening balances, full export | Excel, Zoho, Sage/Odoo, Shopify/Woo exports | full |
| A5 | Invoices, deposit invoices, credit notes, accountant export | Excel/Sage invoices | full |
| B1 | Work orders: assignee, time, QC, finished photo, "Mon travail" | paper | full |
| B2 | Purchasing: reorder points, auto-draft PO, partial receipt, cost per piece | Excel | extend |
| B3 | Delivery routes by city, installation slots, proof of delivery | WhatsApp groups | full |
| B4 | After-sales tickets and warranty | WhatsApp | full |
| B5 | Appointments: showroom slots, reminders | phone | extend visits |
| C1 | Rule builder ("quand / si / alors"), recipes, run log | 7 fixed automations | full |
| C2 | ~~Campaigns~~ deferred (D14); review requests stay as a C1 recipe | — | deferred |
| C3 | Reports: sales, margin per product, lead time, stock value, late, quote→order | dashboard | extend |
| C4 | Documents store per client/order, help pages FR/EN (tours cut, D15) | Drive folders | full |

**D2. Import presets, in this order:** own spreadsheet (Excel/Sheets), Zoho (CRM, Books, Inventory),
Sage, Odoo, Shopify, WooCommerce. HubSpot cut (D16): the generic mapping covers it. (Owner uses all six kinds.)

## 4. Architecture

**D4. Single business per Supabase project; "practice" is the second space.** No `org_id` on 40
tables: one atelier, one project (testing and live are separate projects already). The isolation
the brief asks for ("imports can't write outside the importing business's data") is enforced as:
imports write only through `import_commit`, only to the whitelisted tables of their entity, only in
the space (real or practice) the user is in; every row carries `import_batch`. A second business
would get its own project. Revisit if Interya ever sells the suite.

**D5. Five roles, one matrix.** `app_role` gains `owner`, `artisan`, `accountant`; `manager` stays.
Existing managers become `owner` (keep-one-owner trigger replaces keep-one-manager). The matrix lives
in `lib/admin/permissions.ts` (`can(role, capability)`), pure and unit-tested; the database mirrors it
with `public.can(capability text)` built from a `role_caps` table seeded by migration, used in RLS and
in every RPC. A test compares both for every pair.

| Capability | owner | manager | staff | artisan | accountant |
|---|---|---|---|---|---|
| requests, clients, notes | rw | rw | rw | — | r |
| quotes at catalogue price | rw | rw | rw | — | r |
| discounts, agreed price, cancel, refunds | rw | rw | — | — | r |
| payments record | rw | rw | rw | — | r |
| invoices issue, credit notes | rw | rw | — | — | r |
| production: own steps | rw | rw | rw | rw (assigned) | — |
| work orders assign | rw | rw | — | — | — |
| stock moves, counts, receive | rw | rw | rw | rw (use only) | r |
| materials, suppliers, purchase orders | rw | rw | — | — | r |
| deliveries | rw | rw | rw | r (own route) | — |
| products, prices, shop settings | rw | rw | — | — | — |
| reports, money totals, margin | rw | rw | — | — | r |
| import, export, practice wipe | rw | rw (import only) | — | — | export |
| automations, campaigns | rw | rw | — | — | — |
| users, roles, company identity, bank | rw | — | — | — | — |

MFA (aal2) required for owner, manager, accountant.

**D6. Lists are paged on the server.** Keyset paging, 50 rows, sort by an indexed column; counts from
a separate cheap query. Desk ≥ 1024 px: real `<table>` with sticky header, sortable columns, row
checkbox, bulk bar. Phone: the current cards. One `DataTable` server+client pair used everywhere.

**D7. Global search.** `pg_trgm` GIN indexes on names, phones (digits only), emails, numbers, ICE;
`admin_search(q, limit)` RPC (security invoker, so RLS applies per role) returns typed hits.
Cmd+K palette: lazy-loaded client island (not in first load), searches after 150 ms, plus actions
("Nouveau devis", "Encaisser…", "Aller à…") filtered by `can()`.

**D8. Invoicing (Moroccan rules).** Tables `invoices`, `invoice_lines`, `credit_notes`,
`credit_note_lines`, counter rows per (kind, year) taken `FOR UPDATE` inside `issue_invoice()`, so
`F-2027-0001` has no gaps. Issued rows are immutable (trigger refuses update except `pdf_path`
once, and `status` to `cancelled` only via `issue_credit_note()`). Seller identity is copied
(snapshot jsonb) at issue: name, address, ICE (15 digits), RC, IF, patente, CNSS optional, bank RIB
(24 digits). Buyer ICE required when the client is a company. Lines in HT centimes, TVA rate per
line (20 % default, 0/7/10/14/20 allowed), TVA rounded per line then summed; amount in French words
(`lib/admin/invoice/words.ts`). Deposit invoice from a payment, balance invoice nets deposits.
PDF via `@react-pdf/renderer`, stored once in a private bucket. Issue button off until identity is
complete (checklist item). Rules checked with the accountant before the live switch.

**D9. Import pipeline.**
1. File read in the browser: CSV (own parser, RFC 4180, `;` and `,`, UTF-8/Windows-1252 sniff),
   XLSX via `read-excel-file` (small, no eval) loaded only on the import page; Google Sheets by
   pasting a "publish to web" CSV link, fetched server-side (host allowlist `docs.google.com`,
   5 MB cap, no redirects off-host).
2. Preset guesses the entity and column map (`lib/admin/import/presets/*.ts`, pure); the user
   adjusts; the map is saved per (preset, header hash) in `import_mappings`.
3. Each row normalised and validated in `lib/admin/import/validate.ts` (phone to +212, ICE 15
   digits, money to centimes with `,`/`.`/spaces, dates dd/mm/yyyy and ISO). Preview shows row
   errors and duplicates (phone, email, ICE, external id) with "skip / merge / create".
4. `import_commit(batch_id, entity, rows jsonb)` in chunks of 500, security definer, checks `can('import')`,
   writes only that entity's tables, stamps `import_batch`. `import_batches` keeps who, when,
   file name, counts, mapping, status.
5. Undo: `import_undo(batch_id)` deletes the batch's rows in one transaction, refused (with the
   list) if any row is referenced by something not in the batch (an invoice, a payment). Invoices
   imported as history are never "issued" by us: kind `imported`, outside our numbering.
6. Opening balances at a cut-over date: unpaid invoices (as imported receivables), deposits held
   (as payments on imported open orders), stock on hand (a `count` move dated the cut-over).
Export: every table the role may read, CSV per entity plus one JSON backup (streamed route handler,
owner/accountant).

**D10. Practice mode reuses `demo`.** The existing `demo` flag and `purge_demo()` become "Mode
entraînement": a per-user toggle stored in the session cookie, lists filter `demo = practice`,
a sample generator fills a believable month, "Effacer les données d'entraînement" wipes it. Practice
rows never enter automations, reports or numbering (practice numbers use a `P-` prefix).

**D11. Onboarding.** `onboarding` table (one row, steps jsonb with done/skipped/at). Wizard at
`/admin/setup`, 8 steps (identity, logo, legal and TVA, bank and invoice footer, team invites,
catalogue and prices, opening stock and open orders via import, connections). Leave and resume
anywhere; the dashboard shows a checklist card until all steps are done or dismissed by the owner.

**D12. Automations become rules.** `rules` (trigger, conditions jsonb, actions jsonb, enabled,
built_in), `rule_runs` (rule, subject, at, ok, detail). Triggers are table events written to an
outbox by triggers (`events`) plus time-based ones evaluated by the existing hourly runner. The 7
current keys become built-in recipes with the same claim/done idempotence. Builder: three columns
(Quand / Si / Alors) with typed pickers, no free code. Phase C1.

**D13. Admin design system.** Separate from the site (`app/admin/admin.css` tokens prefixed
`--a-`), light and dark, Inter-like neutral sans self-hosted Latin subset via `next/font/local` (the
site's Manrope is acceptable if bytes win: decided in step 3), density "comfortable" desk / "touch"
phone. Written in `docs/ADMIN-DESIGN.md`.

## 5. Data changes (phase A)

- `app_role` + values; `role_caps`; `can()`; `profiles.role` migration; keep-one-owner trigger.
- `orders.source`, `orders.shop_order_id`, `requests.source` values for lead kinds;
  `submit_shop_order()` replaces the service-key insert; backfill migration; `reviews.origin`.
- `import_batches`, `import_mappings`, `import_batch uuid` column on clients, products, materials,
  suppliers, orders, order_items, quotes, quote_lines, payments, invoices, stock_moves.
- `invoices`, `invoice_lines`, `credit_notes`, `credit_note_lines`, `company_identity` (one row),
  counters in `doc_counters` with year.
- `onboarding`; `pg_trgm` indexes; `admin_search()`.
- RLS on every new table, deny by default, `can()` in each policy.

## 6. Security (step 5, applied per phase)

Every server action and route handler: `requireCan(capability)` (new, replaces role helpers),
zod bounds on every field (string lengths, centime ranges, array sizes), `expectedVersion` on
writes, Origin header equals host on POST route handlers (server actions already compare Origin),
rate limit on login and password reset (`take_rate_limit`, 5 per 15 min per IP+email), MFA for
money roles, `check:secrets` in CI, RLS role tests (each role against each table and RPC), import
tests for cross-entity writes and undo.

## 7. Performance budgets (to agree in step 2)

Production build, `next start`, local, 4× CPU slowdown, Fast 4G:
- JS first load per admin route ≤ 170 KB gzip (shared + route); Cmd+K and import parser excluded
  (lazy).
- LCP dashboard ≤ 1.8 s, order list ≤ 1.5 s.
- Server: list query ≤ 80 ms p95 on 10k orders (seeded).

## 8. Out of scope

Payroll and piecework pay (D17: time and pieces per artisan are reported, not paid); segment campaigns (D14); guided tours (D15); HubSpot preset (D16); multi-business tenancy (D4); Arabic admin (later); a native app; CMI and WhatsApp Cloud
switch-on (accounts still missing; built and faked).

## 9. Test map

- Vitest: permissions matrix, invoice totals/TVA/words/numbering, import parse/presets/validate/
  dedupe, rule matching, paging cursor, search normalisation.
- DB (local Supabase, `scripts/db/*.test.mjs`): RLS per role per table, `issue_invoice` gaps under
  concurrency, immutability, `import_commit` scope, `import_undo` refusal.
- E2E (`scripts/e2e/*.mjs`, 1440 and 390, `perl alarm 600`): the 7 daily jobs, onboarding from an
  empty project, an import per preset with undo, role denials (each role hits every route above it),
  every empty/loading/error state, Cmd+K, keyboard through tables and dialogs.

## Decisions

- D1 One pipeline (owner).
- D2 Import preset order (owner's tools).
- D3 Core first, owner reviews after A (owner).
- D4 Single business per project; practice as second space.
- D5 Five roles, one matrix mirrored in DB.
- D6 Server paging, desk tables.
- D7 Global search via `pg_trgm` RPC, lazy palette.
- D8 Invoicing rules and immutability.
- D9 Import pipeline, undo by batch.
- D10 Practice mode reuses `demo`.
- D11 Onboarding wizard + checklist.
- D12 Rules engine generalises automations (C1).
- D13 Admin design system separate from the site.

## CEO review (2026-11-26)

Mode: **SCOPE REDUCTION**. The plan touches well over 15 files; D3 already phases it, so reduction
was applied inside the plan (cuts offered one by one, owner decided). No outside voice: it needs a
subagent or sending the plan to another AI provider, both excluded by the owner's ground rules.

### Premise (0A)

Real problem: the atelier's work lives in two pipelines, WhatsApp threads, spreadsheets and
someone's head; money stops at "payment recorded", with no legal invoice. Target: the owner opens
one admin for every job in section 2 and stops using Excel/Zoho/Sage for clients, invoices and stock.
Do-nothing cost: shop orders never reach production or stock (`app/[lang]/commande/actions.ts:43`
writes `shop_orders` only), invoices stay in another tool, and nothing helps a new business start.
The plan attacks the pain directly (one pipeline, invoices, import), not a proxy.

### Existing code reused (0B)

| Sub-problem | Reuse | Receipt |
|---|---|---|
| Doc numbers without gaps | `doc_counters` + `next_number()` pattern, extended with a locked year row | `supabase/migrations/20261120000002_quotes_orders.sql:21,28` |
| History | `log_activity` triggers on every new table | `20261118000001_foundation.sql` |
| Version checks | `bump_version` trigger + `expectedVersion` in actions | same |
| Practice data | `mark_demo` / `purge_demo` | `20261127000001_demo.sql:15,39` |
| Hourly jobs, idempotence | `automation_claim` / `automation_done`, `lib/automations/run.ts` | `lib/automations/run.ts:40` |
| PDFs | `@react-pdf/renderer` via `lib/pdf` (quotes, PO, delivery note) | `app/admin/(app)/quotes/[number]/pdf/route.ts` |
| Phone numbers | `lib/admin/phone.ts` (+212 normalisation) | `lib/admin/phone.ts` |
| Money | `lib/money.ts` centimes | `lib/money.ts` |
| Rate limits | `take_rate_limit()` | `20261119000001_requests.sql` |
| Auth gate | `gate()` aal2 for manager | `lib/auth/access.ts:5` |
| E2E driver, TOTP | `scripts/e2e/browser.mjs`, `totp.mjs` | — |
| Product shape for import | `products.data` in catalogue shape; product form keeps only 5 images | learning `products-from-db`, `lib/admin/productForm.ts:26` |

### Dream state (0C)

```
  TODAY                              THIS PLAN (A, then B, C)              12 MONTHS
  two pipelines, no invoices,  --->  one pipeline, 5 roles, invoices, --->  owner runs the atelier from
  no import, phone cards on          import/undo, onboarding, desk          the admin alone; accountant
  desk, no search                    tables, Cmd+K; then work orders,       pulls month-end herself;
                                     routes, after-sales, rules, reports    artisans live in "Mon travail"
```

### Scope decisions

| ID | Item | Decision | Answer |
|---|---|---|---|
| D14 | Segment campaigns (C2) | Deferred to TODOS.md; review requests stay as a C1 recipe | owner, AskUserQuestion D1 "Defer to later" |
| D15 | Guided tours (C4) | Cut | owner, D2 "Cut tours" |
| D16 | HubSpot preset | Cut; generic mapping covers it | owner, D3 "Cut HubSpot preset" |
| D17 | Piecework/hourly pay | Report only (pieces and hours per artisan, CSV) | owner, D4 "Report only" |

Implementation choices below were auto-decided under the owner's standing instruction ("just please
do your thing", 2026-11-26), always taking the recommended option:

- **D18. Public order page and CMI keep working through D1.** `app/[lang]/commande/[ref]/page.tsx:21`
  and `app/api/cmi/boutique/route.ts:36,51` read and write `shop_orders`. `shop_orders` stays the
  checkout record; a trigger mirrors `orders.status` and paid total into the linked `shop_orders`
  row (one direction only, orders win); the CMI boutique callback records a `payments` row on the
  linked order through `record_cmi_payment` instead of updating `shop_orders.paid` directly.
- **D19. Phase A order:** A0 shell and design system, A1 roles, A2 one pipeline, A3 onboarding and
  practice, A4 import/export and opening balances, A5 invoices. Onboarding and import early, as the
  brief asks; invoices last in A because they need identity (A3) and imported history (A4).
- **D20. Invoices stay switched off** until company identity is complete and the accountant signs
  off the numbering and mentions. Morocco's DGI e-invoicing requirements are **unverified** here:
  checked with the accountant before the switch, the data model keeps a `dgi_ref` column free.
- **D21. Budgets are targets until measured.** Before A0 code, record the current production-build
  baseline (JS per admin route, LCP of `/admin`, `/admin/orders`) in `docs/perf/`; budgets in
  section 7 are then confirmed or adjusted with the numbers.
- **D22. Rollout behind a per-module switch.** New modules (invoices, import, rules) read an
  `admin_modules` setting; the old screens stay until the new ones pass e2e, then are removed in
  the same phase.

### Section 1: Architecture

```
 browser (desk / phone)
   │  RSC pages + server actions (requireCan)        Cmd+K island (lazy)   import page (lazy parser)
   ▼                                                        │                   │
 Next 16 app/admin/(app)/**  ──── lib/admin/{permissions,invoice,import,search,paging}.ts (pure, tested)
   │ supabase-js (user JWT, RLS)          │ service key (server-only: cron, checkout, CMI, import fetch)
   ▼                                       ▼
 Postgres: role_caps + can() ─ RLS ─ tables (clients, requests, quotes, orders, payments, invoices,
           import_batches, onboarding, rules...)  ─ RPCs (submit_shop_order, issue_invoice,
           issue_credit_note, import_commit, import_undo, admin_search) ─ triggers (history, version,
           orders→shop_orders mirror, events outbox)
   ▲
 hourly runner (lib/automations/run.ts) ── email / push / WhatsApp integrations (fakes in tests)
```

Coupling added: checkout now depends on `submit_shop_order()` (was a direct insert). Justified: one
transaction creates client, order, items and the `shop_orders` log. Single points of failure:
Supabase (existing). Scale: 10× orders is fine with paging (D6) and indexes; 100× would need the
dashboard aggregate cached (existing `dashboard()` function scans; flagged for C3).

State machine, invoice:
```
 draft ──issue_invoice()──▶ issued ──issue_credit_note()──▶ credited (full)
   │                          │                               
   └─delete (draft only)      └─partial credit note──▶ issued (with credit total)
 issued → draft: refused by trigger.  issued → edited lines: refused.  number reuse: impossible (counter row).
```
State machine, import batch: `previewed → committing → committed → undone`, or `committing → failed`
(partial chunks rolled back by chunk; failed batch can be undone). `undone → committed` refused.

Findings: (1) D18 above (WARNING, resolved). (2) `dashboard()` full scans at 100× (deferred to C3,
noted). No other issues.

### Section 2: Error and rescue map (capability rows; eng review adds methods)

```
 CODEPATH                    | WHAT CAN GO WRONG                     | USER SEES / RESCUE
 submit_shop_order()         | phone match ambiguous, price changed   | checkout re-prices server-side; ambiguous phone → new client + duplicate flag (existing 7-day rule)
                             | DB down                               | checkout error page, cart kept (existing)
 import parse (browser)      | wrong encoding, bad dates, huge file   | preview row errors; >50k rows refused with message; encoding picker
 import Google Sheets fetch  | not published, 404, >5 MB, redirect   | named error under the link field; nothing written
 import_commit chunk         | constraint error mid-batch            | chunk rolled back, batch marked failed with row numbers, "Annuler l'import" offered
 import_undo                 | rows referenced by later records       | refused with the list of blocking records
 issue_invoice               | identity incomplete, buyer ICE missing | button disabled with the missing field named; RPC also refuses
                             | concurrent issue                      | counter row lock serialises; second waits, gets next number
 invoice PDF                 | render fails after issue               | invoice stays issued; "PDF à régénérer" badge, retry button; never re-numbered
 admin_search                | slow on large text                    | 150 ms debounce, 20 hits cap, statement timeout 2 s → "Recherche lente, réessayez"
 orders→shop_orders mirror   | missing link                          | trigger no-ops (web orders only); logged to integration_events
```
No catch-alls planned; every RPC raises a named SQLSTATE mapped to a French message in
`lib/admin/errors.ts`. GAPS: none open at this depth.

### Section 3: Security and threat model

| Threat | Likelihood | Impact | Mitigation in plan |
|---|---|---|---|
| Staff/artisan calls a manager action directly (server actions are public endpoints) | Med | High | `requireCan()` in every action + `can()` in RLS and RPCs; role-denial tests per route (§6, §9) |
| Import writes other entities or tables | Low | High | `import_commit` whitelists tables per entity; RLS; test |
| Import of formulas (CSV injection) into exports | Med | Med | export prefixes `=,+,-,@` cells with `'` |
| Google Sheets fetch as SSRF | Low | High | host allowlist, no redirects off-host, 5 MB, 10 s timeout |
| Accountant role reads PII | — | Med | intended (read-only); MFA required; activity logged |
| Invoice tampering after issue | Low | High | immutability trigger + snapshot jsonb + stored PDF |
| Login brute force | Med | High | rate limit per IP+email on login and reset (§6) |
| Practice data leaking into real reports | Med | Med | `demo` filter in every report RPC; test |
| Root dev account reaching a real project | Low | High | `scripts/db/dev-root.mjs` refuses non-127.0.0.1 URLs |

### Section 4: Data flow and edge cases

```
 file ─▶ parse (encoding sniff) ─▶ map (preset/remembered) ─▶ validate+normalise ─▶ dedupe ─▶ preview
   │ empty file → "Fichier vide"     │ unknown headers → manual map   │ row errors listed, row skipped by default
   │ 0 data rows → nothing to import │ duplicate headers → suffix     │ dup phone/email/ICE → skip|merge|create
 preview ─▶ commit chunks(500) ─▶ batch committed ─▶ undo (one click, refused if referenced)
```
| Interaction | Edge case | Handled |
|---|---|---|
| Commit import | double click | batch id idempotent; second call no-ops |
| Commit import | tab closed mid-commit | chunks already written stay; batch `committing` → resume or undo from history |
| Issue invoice | double click | counter lock + unique (order, kind) for full invoices |
| Wizard | leave mid-step | each step saves on "Continuer"; resume where left |
| Lists | 0 rows / 10k rows | teaching empty state / keyset paging |
| Cmd+K | typing fast | debounce, abort previous request |
| Practice toggle | switched mid-form | form keeps its space id; save refused across spaces |

### Section 5: Code quality

Fits existing patterns (pure lib + RPC + thin actions). Watch: `requireTeam/requireStaff/requireManager`
replaced by one `requireCan`, not added beside them (else two systems). Over-engineering risk: rule
builder (C1) kept to typed pickers, no expression language. No issues beyond these notes.

### Section 6: Tests

Plan §9 covers the new flows. Added by this review (within approved scope): race test for
`issue_invoice` (two sessions), CSV-injection export test, mirror trigger test (order status → public
order page), practice-filter test on dashboard and reports, D18 CMI boutique callback test with the
fake. Flaky risk: time-based rules; tests inject `now`.

### Section 7: Performance

Indexes: keyset columns `(created_at, id)` on every list; `pg_trgm` GIN for search; `import_batch`
partial index. Slow paths: import commit (500-row chunks), `dashboard()` (existing), invoice PDF render
(~300 ms server). Budgets per D21. No N+1: list pages select joined columns in one query.

### Section 8: Observability

`integration_events` (existing) for outside calls; `import_batches` and `rule_runs` are the audit and
debug trail; history triggers for every row change; Sentry (existing) for exceptions. Add a
"Journal" settings page listing failed imports, failed rule runs and PDF failures (A4/C1).

### Section 9: Deployment

Migrations additive only; D1 backfill idempotent (`on conflict do nothing`, keyed by `shop_order_id`);
`app_role` enum values added in their own migration (Postgres needs commit before use, as the repo
already does with `*_enums.sql`). Order: migrate, then deploy. Rollback: revert deploy; new columns
and tables are unused by old code; the mirror trigger is dropped by a down script kept in
`supabase/rollback/`. Post-deploy: smoke e2e (login, order list, checkout) on the testing project.

### Section 10: Trajectory

Reversibility 3/5 (D1 data merge is the one-way part; `shop_orders` kept, so reversible in practice).
Debt: two role helpers during the switch (removed in A1). New engineer in 12 months: matrix in one
file, RPCs named by verb. Fits the repo conventions.

### Section 11: Design and UX (UI scope: yes)

First thing seen: "Aujourd'hui" with what needs me now; second: the list for my role; third: Cmd+K.
| Feature | Loading | Empty | Error | Success | Partial |
|---|---|---|---|---|---|
| Lists | skeleton after 300 ms | teaches next action | inline retry | rows | paged "Suivant" |
| Import | progress per chunk | "Déposez un fichier" | row errors | batch summary + undo | failed batch with undo |
| Invoices | — | "Complétez l'identité" checklist link | named missing field | PDF + send | PDF retry badge |
| Wizard | — | step 1 | field errors | checklist ticks | resume |
```
 login ─▶ (first run) /admin/setup step 1..8 ─▶ Aujourd'hui (+ checklist card) ─▶ lists ─▶ detail ─▶ action
                       └ leave anytime ─────────▶ checklist resumes it
```
Recommend /plan-design-review next (UI scope is large).

### NOT in scope

- Deferred: segment campaigns (D14, TODOS.md).
- Cut: guided tours (D15), HubSpot preset (D16), piecework pay (D17), payroll, multi-business, Arabic admin.

### Failure modes registry

```
 CODEPATH              | FAILURE              | RESCUED | TEST | USER SEES              | LOGGED
 submit_shop_order     | DB error             | Y       | Y    | checkout error, cart kept | Sentry
 import_commit         | constraint mid-batch | Y       | Y    | failed batch + undo     | import_batches
 import_undo           | referenced rows      | Y       | Y    | blocking list           | activity
 issue_invoice         | concurrent issue     | Y       | Y    | next number, no gap     | activity
 invoice PDF           | render error         | Y       | Y    | retry badge             | Sentry
 mirror trigger        | no link              | Y       | Y    | nothing (web only)      | integration_events
 admin_search          | timeout              | Y       | Y    | "Recherche lente"       | Sentry
```
CRITICAL GAPS: 0.

### Implementation tasks (from this review)

- [ ] **T1 (P1, human: ~1h / CC: ~10min)** perf — record baseline before A0 (D21). Files: `docs/perf/2026-11-26-admin-baseline.md`. Verify: numbers from `next build` + Lighthouse run.
- [ ] **T2 (P1, human: ~1d / CC: ~1h)** pipeline — mirror trigger and CMI boutique via `payments` (D18). Files: new migration, `app/api/cmi/boutique/route.ts`. Verify: e2e shop + paylinks.
- [ ] **T3 (P1, human: ~2h / CC: ~15min)** modules — `admin_modules` switch (D22). Verify: unit + e2e hidden when off.
- [ ] **T4 (P2, human: ~2h / CC: ~15min)** export — CSV injection guard. Verify: unit test with `=cmd` cell.
- [ ] **T5 (P2, human: ~4h / CC: ~30min)** ops — "Journal" page of failed imports, rule runs, PDFs. Verify: e2e error state.

### Decision ledger

| ID | Owner | Current | Status | Approval |
|---|---|---|---|---|
| D1–D3 | owner | as written | approved | AskUserQuestion 2026-11-26 (pipeline, tools, scope) |
| D4–D13 | plan | as written | approved | owner standing instruction "just please do your thing" |
| D14–D17 | owner | cuts as above | approved | AskUserQuestion D1–D4 2026-11-26 |
| D18–D22 | CEO review | as above | approved | standing instruction, recommended options |

Approval readiness: PASS (D1–D22).

### Completion summary

```
  Mode selected        | SCOPE REDUCTION
  System Audit         | 2 pipelines; no invoices/import/search; public order page + CMI depend on shop_orders
  Step 0               | reduction inside D3 phasing; 4 cuts decided by owner
  Section 1  (Arch)    | 2 issues (D18 resolved, dashboard scan deferred to C3)
  Section 2  (Errors)  | 10 paths mapped, 0 GAPS
  Section 3  (Security)| 9 threats, 0 unmitigated High
  Section 4  (Data/UX) | 7 edge cases mapped, 0 unhandled
  Section 5  (Quality) | 2 notes
  Section 6  (Tests)   | 5 tests added to map, 0 gaps
  Section 7  (Perf)    | 0 issues; baseline first (D21)
  Section 8  (Observ)  | 1 gap → T5
  Section 9  (Deploy)  | 2 risks (enum commit, backfill) handled
  Section 10 (Future)  | Reversibility: 3/5, debt items: 1
  Section 11 (Design)  | 0 issues; design review recommended
  NOT in scope         | written (6 items)
  Error/rescue registry| 10 rows, 0 CRITICAL GAPS
  Failure modes        | 7 total, 0 CRITICAL GAPS
  TODOS.md updates     | 1 item (campaigns)
  Outside voice        | unavailable (subagents and external providers excluded by owner)
  Lake Score           | N/A (cuts differ in kind)
  Diagrams produced    | architecture, 2 state machines, import data flow, user flow
  Unresolved decisions | 0
```

## Design review (2026-11-26)

Target: this plan. Surface class: **OPERATE** (app UI) for every admin screen; the client's private
link and PDFs keep their current look (out of this review). No DESIGN.md for the admin yet; the
2026-11-18 admin look spec and `app/admin/admin.css` are the existing system. Mockups: not generated
(design binary has no image key on this machine). Outside voices: not run (owner's rule).

Initial rating **4/10**: the plan says what each module does and lists states for four features,
but not what each role sees first, how navigation is grouped, what tables look like, or how the
phone screens differ. A 10 names the nav, the per-role home, the list/detail anatomy at each width,
the state copy, the type and token choices, and the keyboard model.

All fixes below were auto-decided with the recommended option under the owner's standing instruction
("just please do your thing", 2026-11-26). None changes what customers see.

### Pass 1: Information architecture (4 → 9)

**D23. Navigation grouped by job, shaped by role.** Desk sidebar (240 px, collapsible to 64 px icons):
```
 Aujourd'hui
 VENTES      Demandes · Devis · Commandes · Factures
 ATELIER     Production (Mon travail for artisans) · Livraisons · SAV · Rendez-vous
 STOCK       Matériaux · Achats · Fournisseurs
 Clients
 Catalogue   Produits · Boutique
 Rapports
 ─────────
 Réglages · Aide · [Mode entraînement switch] · profile
```
Group labels are sentence-case small text, not caps. Items the role can't use are hidden, not greyed.
Phone bottom bar, five slots, per role:
- owner/manager: Aujourd'hui, Demandes, Commandes, Rechercher, Plus
- staff: Aujourd'hui, Demandes, Commandes, Livraisons, Plus
- artisan: Mon travail, Stock, Rechercher, Plus
- accountant: Factures, Paiements, Rapports, Plus
"Rechercher" opens the Cmd+K palette full-screen. The section tab rows inside "Commandes" go; quotes,
production, deliveries and stock become their own pages.

**Per-role home ("Aujourd'hui"), in this order:** (1) what needs me now, as short lists capped at 5
with "Voir les N" (unanswered requests, quotes to chase, late orders, today's deliveries, low stock);
(2) setup checklist card until done (D11); (3) money line for owner/manager/accountant only. Artisan
home is "Mon travail": my next steps, oldest promised date first.

**List page anatomy:** title + count, one primary action right; one row: search field, filter chips,
saved views ("En retard", "À encaisser"...), sort; then the table. **Detail anatomy:** header (number,
client, status pill, single next action), main column (lines, steps, history), side column 320 px
(client, money, files).

### Pass 2: Interaction states (3 → 9)

**D24. One state contract for every surface.**
```
 SURFACE        | LOADING                    | EMPTY (copy, action)                                   | ERROR                         | SUCCESS            | PARTIAL
 List/table     | row skeletons after 300 ms | "Aucune commande pour l'instant." + "Créer une commande"| inline banner + Réessayer     | rows               | "Suivant" keyset
 Filtered list  | same                       | "Rien ne correspond." + "Effacer les filtres"          | same                          | rows               | —
 Detail         | header first, sections stream | —                                                   | "Introuvable" page + back     | —                  | section-level retry
 Form save      | button "Enregistrement…"   | —                                                      | message under field + summary at top | toast "Commande enregistrée" | stale version: "Modifié par {nom}, recharger"
 Import         | progress "Ligne 1 200 / 4 000" | dropzone "Déposez un fichier CSV ou Excel"        | row errors table, download CSV of errors | summary + "Annuler l'import" | failed batch + undo
 Invoice        | —                          | "Complétez l'identité de l'entreprise" link to setup  | named missing field           | PDF preview + send | PDF retry badge
 Cmd+K          | spinner after 300 ms       | "Aucun résultat pour « … »" + create actions           | "Recherche indisponible"      | grouped hits       | —
 Wizard step    | —                          | step intro sentence                                    | field errors                  | tick on checklist  | resume banner
 Practice mode  | —                          | "Générer des données d'exemple"                         | —                             | amber top stripe "Mode entraînement" on every page | —
```
Empty states say what will appear and give the one action that makes it appear; first-run lists also
link the matching import preset ("Importer vos clients depuis Excel, Zoho…").

### Pass 3: Journey (5 → 8)

**D25. Three storyboards drive the e2e tests and the help pages.**
```
 OWNER, FIRST RUN
 1 logs in, sees /admin/setup step 1     | unsure, "how long?"     | step counter "1 sur 8, ~15 min", "Plus tard" always visible
 2 fills identity, uploads logo           | progress                | live invoice preview beside the form
 3 imports clients from Excel             | anxious about breaking  | preview with row errors, nothing written until "Importer", undo shown after
 4 lands on Aujourd'hui with checklist    | relief                  | checklist card, practice-mode tip
 ARTISAN, A WORKDAY (phone, one hand)
 1 opens Mon travail                      | wants next task         | first card = next step, big "Commencer"
 2 starts, works, taps "Terminé" + photo  | hands busy              | 56 px buttons bottom half, camera opens directly
 ACCOUNTANT, MONTH-END
 1 opens Factures, filter "Novembre"      | needs completeness      | totals HT/TVA/TTC row at top, gaps impossible (D8)
 2 exports CSV + ZIP                      | done                    | one "Exporter le mois" button
```
5-second read: status pills and counts; 5-minute: one obvious next action per screen; long term:
the owner trusts numbers because every figure links to its rows.

### Pass 4: AI slop risk (6 → 9)

Hard rejection 7 ("app UI made of stacked cards") applies to today's desk lists (pain point 2).
**D26.** Desk lists are tables (D6); the home uses short lists, not a KPI tile mosaic; no coloured
card fills or left-border accents (production cards are filled red today: replace with a "En retard"
pill and red date text); status always pill + word; one accent (brass) used only for current nav item,
primary progress and focus. Litmus: brand in first screen (wordmark only) yes; one anchor per screen
(the list or the next action) yes; scannable by headings yes; cards necessary only on phone lists and
the kanban board.

### Pass 5: Design system alignment (3 → 8)

**D27. `docs/ADMIN-DESIGN.md` (step 3) is the admin's source of truth, starting from the 2026-11-18
tokens.** Keep espresso ink, neutral ground, brass accent, status pills with words. Add: dark theme
(system default, switch in profile; tokens redefined under `prefers-color-scheme` and
`[data-theme]`), density (desk rows 40 px, phone rows ≥ 56 px), table, filter chip, saved view, bulk
bar, command palette, stepper, toast, confirm dialog. **Type: Manrope stays** for the admin (already
self-hosted, zero extra bytes, has tabular figures); Cormorant only for the wordmark. This settles
D13's open font choice. Prefix `--a-`; all colours in tokens.

### Pass 6: Responsive and accessibility (5 → 9)

**D28. Widths and input.**
- 390: bottom bar, cards, sheets from the bottom, sticky action bar, targets ≥ 44 px (primary 56 px on workshop/delivery screens), no hover-only controls.
- 768: same as phone with two-column forms; board columns 2 visible.
- 1024: sidebar collapsed to icons, tables appear.
- 1440: full sidebar, table + optional side preview panel (click row: preview; Enter: open).
- Keyboard: Cmd/Ctrl+K palette, `/` focus search, `j`/`k` move rows, `x` select, `Enter` open, `e` edit, `Esc` close; dialogs trap focus and return it; skip link to main.
- Screen readers: `nav` landmarks, tables with `th scope`, sort state in `aria-sort`, saves announced in a polite live region, errors in an assertive one, pill text never colour-only.
- Contrast ≥ 4.5:1 for text in both themes, checked by the e2e screen rules.

### Pass 7: Decisions settled here

| Decision | Settled |
|---|---|
| Invoice and credit-note PDF look | same layout family as the quote PDF (customers already know it), legal block added (D8) |
| Practice-mode signal | amber stripe at the top of every page + "P-" numbers (D10) |
| Default theme | follows the system; owner can force light or dark |
| Confirm dialogs | only for destructive or irreversible actions (cancel order, issue invoice, undo import, wipe practice); everything else saves with an undo toast |
| Bulk actions v1 | assign, change status, export; no bulk delete |

### Design review summary

```
 Pass 1 Info arch    4 → 9    Pass 4 Slop       6 → 9
 Pass 2 States       3 → 9    Pass 5 System     3 → 8 (ADMIN-DESIGN.md not written yet)
 Pass 3 Journey      5 → 8    Pass 6 Responsive 5 → 9
 Pass 7              5 decisions settled, 0 deferred
 Overall (lowest)    3 → 8
```
Not in scope: guided tours (D15); redesign of the client link and public site. Already exists: tokens
and pill colours (2026-11-18 spec), `admin.css`, phone order detail (keep), e2e `screenRules`.
Tasks: write `docs/ADMIN-DESIGN.md` (step 3); replace production card fills; tables at ≥ 1024.

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 1 | CLEAR | mode: SCOPE_REDUCTION, 0 critical gaps |
| Outside Review | none | Independent 2nd opinion | 0 | unavailable | no completed external review (owner excludes subagents and external providers) |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 0 | — | — |
| Design Review | `/plan-design-review` | UI/UX gaps | 1 | CLEAR | score: 4/10 → 8/10, 6 decisions |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | — | — |

- **OUTSIDE COVERAGE:** none; CEO and design phases unavailable by owner's ground rules.
- **VERDICT:** CEO + DESIGN CLEARED; eng review required.

NO UNRESOLVED DECISIONS
