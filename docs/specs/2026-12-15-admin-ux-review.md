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
| D11 | Type | Inter Tight + tabular numbers |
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

- Inter Tight, self-hosted through `next/font` (about 35 KB), admin only. `font-variant-numeric: tabular-nums` on tables, money and dates.
- No uppercase eyebrows. Group headers: sentence case, 13 px semibold, with a count.
- `ListToolbar` on every list: row 1 saved views as tabs with counts; row 2 search, Filtrer (facets, not chips), Trier, Affichage (liste / tableau / cartes). It builds on the existing views kit (CON-87, CON-133) and absorbs CON-173 to CON-176.

### D13 Phone records

- Inside a record: no bottom tab bar; back in the header; one full-width bottom bar with the primary and "…"; safe-area padding.
- Stepper: "Étape 1 sur 4 · Confirmée" and a thin progress bar.
- Tabs scroll sideways; no arrow buttons.
- Every tap target ≥ 44 px, checked by an e2e assertion.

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

## Rollout (D14): 7 slices

Each slice: own branch and PR, e2e at 1440×900 and 390×844, before/after screenshots, a hand-over file, merged under the standing yes once CI is green. The admin works after every merge.

| Slice | Issue | Content | Blocked by |
|---|---|---|---|
| 1 | CON-181 | Workflow nav, full-width shell, Inter Tight, no eyebrows, ADR for URLs and prefs | — |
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
