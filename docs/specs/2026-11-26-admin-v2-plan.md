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
| C2 | Campaigns: segments, WhatsApp/email, review requests | — | light |
| C3 | Reports: sales, margin per product, lead time, stock value, late, quote→order | dashboard | extend |
| C4 | Documents store per client/order, guided tours, help pages FR/EN | Drive folders | full |

**D2. Import presets, in this order:** own spreadsheet (Excel/Sheets), Zoho (CRM, Books, Inventory),
Sage, Odoo, Shopify, WooCommerce, HubSpot. (Owner uses all of the first six kinds.)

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

Payroll; multi-business tenancy (D4); Arabic admin (later); a native app; CMI and WhatsApp Cloud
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
