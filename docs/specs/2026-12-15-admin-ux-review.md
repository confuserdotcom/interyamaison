# Admin UX/UI review: enterprise redesign plan (CON-180)

Date: 2026-12-15. Reviewer: Claude (plan-design-review), with the owner answering 14 decisions (D1 to D14).
Scope: everything under `/admin`. The public site and the 3D studio are out of scope.

The owner's brief: think like a senior enterprise UX designer. `docs/ADMIN-DESIGN.md` may be overruled where it makes the product uglier or harder to use. This spec overrules it wherever the two disagree; slice 1 (CON-181) updates `ADMIN-DESIGN.md` to match.

## Why

The admin is the atelier's daily tool. Today it scores **5/10** at first look as enterprise software, and **3/10** on its weakest pass (information architecture). It works, but people fight it:

| Finding | Where | Cost to the user |
|---|---|---|
| 20 sidebar entries, some named twice (Production / Atelier, Matériaux / Stock) | every page | hunting for pages |
| Content capped at 880 px | every page at 1440 | 40% of the screen empty, tables wrap |
| Request page is 2,100 px tall, Suivi and Save at the bottom | `/admin/requests/[id]` | scroll to save, changes lost |
| 21 buttons on one order; the step can be changed in two places; WhatsApp green is louder than the next step | `/admin/orders/[id]` | wrong click, unclear next step |
| Quote lines are nested boxed forms; 6 send buttons of equal weight | `/admin/quotes/[id]` | a screen per line, send by accident |
| Save buttons everywhere | most forms | forgotten saves |
| Each list has its own filter bar | lists | relearn each page |
| Dashboard 3.5 screens long; empty charts draw dotted lines | `/admin/dashboard` | looks broken, numbers hard to find |
| Phone: rows clipped, sticky CTA stacked on the tab bar, stepper truncated, tab arrows, targets 23 to 31 px | 390 px | mis-taps, a quarter of the screen is chrome |
| Mixed uppercase eyebrows; Next dev badge over the collapse control | everywhere | noise |

Screenshots of the audit (1440 and 390) were taken on the local stack; they are not committed (data is seed data, files are large). Each slice takes its own before/after shots.

## Scores

| Pass | Before | After this plan |
|---|---|---|
| 1 Information architecture | 3 | 8 |
| 2 States (loading, empty, error, saving) | 4 | 8 |
| 3 User journey | 5 | 8 |
| 4 Generic "AI look" (stacked boxed cards) | 4 | 8 |
| 5 Design system | 5 | 8 |
| 6 Responsive and accessibility | 4 | 8 |
| **Overall (lowest pass)** | **3** | **8** |

## The decisions

| # | Decision | Owner's pick |
|---|---|---|
| D1 | Audit on the local stack (seeded local database) | Boot local stack |
| D2 | Scope: full plan, shell first | Full plan |
| D3 | Navigation | Workflow nav, 9 places |
| D4 | Record pages | Facts rail, inline edit |
| D5 | Lists and records together | Split view at 1280 px and wider |
| D6 | Dashboard | 6 numbers + tabs |
| D7 | How fields save | Optimistic + undo/rollback |
| D8 | Quote draft | Auto-save draft, deliberate send |
| D9 | After the main action | Advance to the next row (split view only) |
| D10 | Buttons | One primary + split "Envoyer ▾" |
| D11 | Type | The device's own UI font + tabular numbers (amended 2026-12-15: no web font, ADR 0011 and CON-104 stand) |
| D12 | List controls | One ListToolbar |
| D13 | Phone records | Hide tab bar, one bottom action bar |
| D14 | Rollout | 7 slices, one Linear issue and PR each |

### D3 Navigation: 9 places, named after the work

```
Aujourd'hui
Boîte                 requests, shop leads, shop orders to confirm, reviews
Devis
Commandes
Atelier               tabs: Production · Livraisons · Agenda
Clients
──────────
Stock                 tabs: Matériaux · Achats · Fournisseurs
Catalogue             tabs: Produits · Boutique · Tarifs · Promos
Finances              tabs: Factures · Tableau de bord
──────────
(avatar menu)         SAV · Journal · Réglages · Langue · Se déconnecter
```

- SAV, Journal and Réglages also come up in ⌘K search.
- Every old URL keeps working with a redirect.
- Personal sidebar choices (CON-91, `admin_prefs`) are migrated to the new keys, never dropped. Entries a person hid stay hidden.
- Role rules in `lib/admin/nav.ts` stay: an atelier role still sees only what it may open.
- Slice 1 writes an ADR (next number in `docs/architecture/decisions/`) for the URL map and the prefs migration before building, because bookmarks and saved views depend on it.

### D4 Record template (request, quote, order)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ ← Commandes   C-2026-0004 · Salma B.   [Confirmée]      [Lancer la fabrication] [Envoyer ▾] [⋯] │
├─────────────────────────────────────────────────────────┬────────────────────┤
│ Main work column                                        │ Facts rail 320 px  │
│  - order: lines, production steps, notes, timeline      │ Statut     ▾       │
│  - request: conversation, photos, measures              │ Responsable ▾      │
│  - quote: line table, totals                            │ Promis le  ▾       │
│                                                         │ Montant · Payé     │
│                                                         │ Client  →          │
│                                                         │ Lien de suivi ⧉    │
└─────────────────────────────────────────────────────────┴────────────────────┘
```

- One primary action, chosen by the current step (Confirmée: "Lancer la fabrication"; En fabrication: "Marquer prête"; Prête: "Prévoir la livraison").
- The step changes in one place only: the primary action or the rail's Statut field.
- The rail is sticky; below 1024 px it moves above the main column as a compact block.

### D5 and D9 Split view (≥ 1280 px)

- List about 420 px on the left, the record template on the right.
- j / k move, Enter opens the full page, Esc closes the pane. The URL follows the selection, so a link or a reload lands on the same record.
- After the primary action, the next row opens and a toast says "Devis envoyé · Voir". At the end: "Boîte vide · rien d'autre ce matin", with a link to Aujourd'hui.
- Below 1280 px and on phone: full page, no auto-advance (a phone user should see what they just did).

### D6 Dashboard

- One row of 6 numbers: Encaissé, Reste à encaisser, Commandes confirmées, Première réponse (median), En retard, Marge matière. Each has the change against the previous period and opens the list behind it.
- Tabs: Ventes, Ce qui se vend, Délais, Stock. One CSV per tab.
- An empty chart is a sentence, not axes.

### D7 Inline save

| State | What the person sees |
|---|---|
| Saving | Value changes at once; a small spinner in the field for > 300 ms |
| Saved | Toast "Statut → En cours · Annuler", 6 s |
| Undo | Old value back, toast "Annulé" |
| Failed | Value rolls back, red outline, "Pas enregistré : <raison> · Réessayer" |
| Offline | Field disabled, banner "Hors ligne · les changements reprendront à la reconnexion" (no queued writes in v1) |

One shared hook, `useInlineSave`, unit-tested first. Server actions validate with zod as today.

### D8 and D10 Quote editor

- Draft auto-saves 800 ms after the last change. Status line: "Brouillon enregistré · il y a 3 s" or "Pas enregistré · Réessayer".
- Two tabs on one draft: the save carries the version it started from; a stale save gets "Modifié ailleurs · Recharger" and does not overwrite.
- Lines: dense table Libellé / Qté / PU / Remise / Total, detail row expands for description, photo, dimensions.
- **Every price and total comes from the server (`lib/shop/pricing.ts` `priceFor`).** The editor shows what the server returns; it never computes.
- "Envoyer ▾": WhatsApp (default), E-mail, Remis autrement. Confirm dialog shows the server total and the client's number or address. A sent quote locks; "Nouvelle version" makes an editable copy.
- PDF download and preview move to "…".

Button rule for the whole admin: one solid ink primary per view; everything else outline or ghost; WhatsApp keeps its green on the icon only.

### D11 and D12 Type and lists

- The device's own UI font (San Francisco, Segoe UI, Roboto), as ADR 0011 and CON-104 decided: no web font to download for a work tool. Amended 2026-12-15: an earlier draft of this spec said Inter Tight, then Inter; both are dropped, because the owner already chose the system font in CON-104 and the Shopify feel comes from the canvas, cards and spacing, not the typeface. `font-variant-numeric: tabular-nums` on tables, money and dates.
- No uppercase eyebrows. Group headers: sentence case, 13 px semibold, with a count.
- `ListToolbar` on every list: row 1 saved views as tabs with counts; row 2 search, Filtrer (facets, not chips), Trier, Affichage (liste / tableau / cartes). It builds on the existing views kit (CON-87, CON-133) and absorbs CON-173 to CON-176.

### D13 Phone records

- Inside a record: no bottom tab bar; back in the header; one full-width bottom bar with the primary and "…"; safe-area padding.
- Stepper: "Étape 1 sur 4 · Confirmée" and a thin progress bar.
- Tabs scroll sideways; no arrow buttons.
- Every tap target ≥ 44 px, checked by an e2e assertion.

## Look: inspired by Shopify's admin (added 2026-12-15)

The owner's reference for the look is Shopify's admin (Polaris). We copy the feel, not the package: `@shopify/polaris` React is deprecated and its web components only run inside Shopify. The Astryx tokens in `lib/admin/astryx/interya.ts` give us the same look.

**Canvas and cards**
- Grey canvas `#f1f1f1` (dark `#111111`). Each block of content sits in a white card: 12 px corners, soft shadow `0 1px 0 rgba(0,0,0,.05), 0 0 0 1px rgba(0,0,0,.06)`, no hard border.
- Card anatomy: a title row (15 px semibold, optional action on the right), the body, an optional footer separated by a hairline.
- Sidebar on `#ebebeb`; the selected item is a white pill. Top bar: the page title, a ⌘K search field always visible in the middle, notifications on the right.
- Lists are one card: saved-view tabs, then `ListToolbar`, then the table (Shopify's "IndexTable" pattern). Records: one card per section, the facts rail as its own card on the right.
- Phone: cards go full width with no side margin, and the bottom action bar (D13) is kept.

**Motion** (small, quick, never in the way)

| What | How | Time |
|---|---|---|
| Enter (row, card, toast) | fade + 4 px rise | 150 ms ease-out |
| Exit | fade | 100 ms |
| Popover, menu | scale 95→100 % from where it opens + fade | 150 ms |
| Sheet, dialog | slide or scale + fade | 200 ms |
| Button press | scale 0.98 | 100 ms |
| Saved | a tick draws in next to the field | 200 ms |
| Row hover | colour only | 100 ms |

Under `prefers-reduced-motion` nothing moves: only colour and opacity change. The timings live in `components/admin/ui/motion.ts`.

**No overflow**
- Every flex or grid child in the kit has `min-w-0`. Long words wrap (`overflow-wrap: anywhere`). Text that is cut off keeps its full value in a `title`.
- Tables scroll sideways inside their card, never the page.
- The check already exists: `scripts/e2e/overflow-admin.mjs` (CON-136) visits every admin page and fails when text or a box spills out, at 1440, at 125/150/200 % zoom (1152, 960, 720 px wide) and at 390, in fr and en (`npm run e2e:overflow`, `npm run e2e:overflow-en`). Slices reuse it and add their new pages to its list; nobody writes a second one. Slice 0 adds very long names and very large amounts to the data it loads, so it sees the worst case.

## Lessons from earlier Admin redesign issues (added 2026-12-15)

The owner asked that this redesign learn from the 60 issues already in the Admin redesign project, so no work is done twice. Each lesson names the issue it comes from and the slice that must honour it.

**Decided already: do not reopen**

| Lesson | From | Applies to |
|---|---|---|
| The admin is neutral black and white; colour is kept for state. The font is the device's own UI font, no web font. | CON-104, ADR 0011 | 0, all |
| One overflow check covers every page at 1440, 125/150/200 % zoom and 390, fr and en. Reuse `overflow-admin.mjs`, add pages to it. | CON-136 | 0, all |
| One `ChoiceCards` control for radio groups: dot and label on one line, 44 px at every width (the `md:min-h-9` shortcut broke CI). 2 or 3 short choices use a segmented control. | CON-130, CON-188 | 0, 2, 4 |
| No field a non-technical person cannot fill: plain label, one-line hint, a sensible default, rows instead of pipe text. | CON-137, CON-172, CON-177 | 2, 3, 4 |
| A form sits on one grid: same field heights, aligned columns, no control that wraps under the others. | CON-135 | 2, 3, 4 |
| The whole row opens the record (one real link stretched over the row). | CON-132 | 5 |
| Lists use the views kit (filter, group, sort, display, all in the address) and saved views in the sidebar. `ListToolbar` is a new face on that kit, not a new kit. | CON-87, CON-90, CON-133, CON-173 to 176 | 5 |
| Ticking several rows and acting on them stays (Clients, Atelier, Commandes). | CON-92, CON-124 | 5 |
| The same keys on every list (j, k, Enter, x, /, g then a letter) and the "?" sheet. Split view adds to them, it does not invent its own. | CON-93 | 5 |
| The order page's standing facts (client, tracking link, review, follow-up, manager) appear once, in a side column. `RecordLayout` keeps that, it does not bring the repeats back. | CON-131 | 2, 3 |
| The request page is a conversation with one main reply button. | CON-66 | 3 |
| Sidebar: sections fold, the rail shows one icon per section with a flyout, each person hides and reorders entries. The new 9-place nav maps everyone's saved choices; nobody loses them. The whole section title folds the section. | CON-86, CON-91, CON-94, CON-134 | 1 |
| Every admin page has one `<main>` landmark, and the skip link points at it. | CON-115 | 1, 2 |
| `admin.css` is gone; everything is on the kit and its tokens. A raw colour in a component fails `check-admin-tokens`. | CON-76 | all |
| Lighthouse accessibility 95 or more on each redesigned page, measured, not assumed. | CON-76, CON-161 | every slice's proof |
| New text ships in fr and en; translating old pages stays in CON-109 to 113. | CON-97 | all |

**Mistakes that cost a second pass**

- A test that is already red hides new breakage (CON-138, CON-139, CON-171, CON-188). Each slice starts by running its e2e on clean `main` and fixes or files what is red before changing anything.
- Shortcuts in a shared control spread to every page (CON-188: one `md:min-h-9` turned main's CI red). Kit changes run the full admin e2e, not only the page in hand.
- Tests that seed data must follow the row-level security rules of today, not of the day they were written (CON-139).
- A fast undo can lose the next click (CON-178). Optimistic saves in `useInlineSave` (slice 2) wait for the server state before taking a new click on the same row.
- Mockups were redone when the owner preferred real, clickable builds (CON-72). Proof is screenshots of the running admin.

## Journeys this must make easy

1. **Morning triage** (desktop): Aujourd'hui, then Boîte in split view; j/k through requests, answer, advance; empty-state message at the end.
2. **Quote** (desktop): from a request, "Créer le devis"; lines in the table; draft saves itself; "Envoyer ▾ WhatsApp", confirm with the server total.
3. **Atelier run** (phone): Atelier, Production; open an order; one bottom button "Marquer prête".
4. **Delivery** (phone or desktop): Atelier, Livraisons; plan, then "Livrée" from the record's primary.

## States to design in each slice

| Surface | Loading | Empty | Error | Partial |
|---|---|---|---|---|
| Inline field | spinner after 300 ms | placeholder "Ajouter…" | rollback + reason | n/a |
| Quote draft | skeleton table | "Ajoutez une première ligne" + Enter hint | "Pas enregistré · Réessayer" | conflict "Modifié ailleurs" |
| Split pane | skeleton in pane only | "Choisissez une ligne" | "Impossible d'ouvrir · Réessayer" | n/a |
| Dashboard tab | skeleton numbers | a sentence per chart | per-tile error, other tiles still show | n/a |
| Lists | skeleton rows | sentence + one action ("Aucune demande · Partager le lien du studio") | banner with retry | n/a |

## Accessibility

- Split view: two landmarks ("Liste", "Fiche"), focus moves to the record heading on open and back to the row on Esc, `aria-current` on the open row.
- Toasts in a polite live region; undo reachable by keyboard (focus is not stolen).
- Split button: menu button pattern, arrow keys inside.
- Contrast stays AA on the neutral theme (CON-104).

## Rollout (D14): slice 0, then 7 slices

Each slice: own branch and PR, e2e at 1440×900 and 390×844, before/after screenshots, a hand-over file, merged under the standing yes once CI is green. The admin works after every merge.

| Slice | Issue | Content | Blocked by |
|---|---|---|---|
| 0 | CON-189 | Shopify-like tokens, motion kit, long-data overflow run, bug sweep | — |
| 1 | CON-181 | Workflow nav, full-width shell, no eyebrows, ADR for URLs and prefs | CON-189 |
| 2 | CON-182 | `RecordLayout`, `useInlineSave`, button rule | CON-181 |
| 3 | CON-183 | Request and order pages on the template | CON-182 |
| 4 | CON-184 | Quote editor | CON-182 |
| 5 | CON-185 | `ListToolbar` + split view + advance | CON-183 |
| 6 | CON-186 | Phone record bar, 44 px targets | CON-183 |
| 7 | CON-187 | Dashboard | CON-181 |

## Not in scope

- Public site, shop checkout, 3D studio.
- English translation of the admin (CON-109 to CON-113); new strings in these slices ship in fr and en, the existing ones stay with those issues.
- Pricing rules or payment flows: untouched. The quote editor only shows server prices.
- Offline write queue (v1 shows "Hors ligne" and blocks edits).
- Mockup images: skipped on purpose. The owner prefers real, clickable builds checked by screenshot.

## What already exists and is reused

- Astryx kit in `components/admin/ui/` (form controls, dialog, toast from CON-83).
- Views kit with filter, sort, group in the URL (CON-87, CON-133) and saved views (CON-90): the base of `ListToolbar`.
- Nav data and roles in `lib/admin/nav.ts`; personal prefs (CON-91).
- Keyboard sheet "?" (CON-93) gets j/k/Enter/Esc for split view.
- Row click on tables (CON-132), bulk select (CON-92).

## Risks

- **Two-tab conflicts on quotes**: need a version column or `updated_at` check in the save action. Local DB only during build; a migration for the remote databases needs the owner's yes.
- **Prefs migration** (slice 1): a mapping script for `admin_prefs`; run on the live database only with the owner's yes.
- **Mixed look** for about two weeks while slices land (accepted in D14).

## Design Review Completion Summary

- Decisions asked: 14. Answered: 14. Unresolved: 0.
- Overall score: 3/10 before (lowest pass), 8/10 planned.
- Output: this spec, CON-180 (review) and CON-181 to CON-187 (build slices), chained by "blocked by".
- Next: CON-181.

## GSTACK REVIEW REPORT

| Review | Status | Notes |
|---|---|---|
| plan-design-review | done 2026-12-15 | 7 passes, 14 decisions, score 3 → 8 |
| plan-eng-review | not run | suggested before CON-182 (hook and conflict handling) |

NO UNRESOLVED DECISIONS
