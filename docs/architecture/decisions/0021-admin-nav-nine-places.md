# 0021. The admin sidebar shows 9 places; every page keeps its URL

- Status: Accepted
- Date: 2026-12-16
- Decided by: the owner (D3 "workflow nav, 9 places" in `docs/specs/2026-12-15-admin-ux-review.md`); this ADR records how
- Linear: CON-181 (slice 1 of the admin redesign, CON-180)

## Context

The sidebar listed 20 pages: four primaries per role, then six sections (Ventes, Atelier, Prix,
Stock, Catalogue, Pilotage). Some names were doubled (Production and Atelier, Matériaux and Stock).
The spec (D3) asks for 9 places named after the work:

```
Aujourd'hui · Boîte · Devis · Commandes · Atelier · Clients
──────────
Stock · Catalogue · Finances
(account menu) SAV · Journal · Réglages
```

Two things depend on the pages and their keys, so they must not break:

- **URLs.** Bookmarks, links in WhatsApp messages, notifications, and saved views (CON-90,
  `admin_views.page`) all point at page URLs such as `/admin/production`.
- **Each person's sidebar** (CON-91): `admin_prefs.nav` holds `{ hidden, order }` as lists of
  entry keys (`production`, `invoices`, ...). The spec says nobody may lose these choices.

## Options

1. **New URLs per place** (`/admin/atelier/production`, ...) and a redirect for every old one.
   Good: the address says the place. Bad: about 20 redirects to keep forever, saved views and
   notification links to rewrite in the database, and every e2e test touched, for no gain the
   person can see.
2. **Keep every URL; a place is a named group of existing pages.** The sidebar links each place to
   its first page the role may open. A place with more than one page shows its pages as tabs at
   the top of each of them. Good: no URL, saved view or link changes, so there is nothing to
   redirect. Bad: the address does not name the place (it names the page, as before).
3. **Rewrite `admin_prefs` on the live database** with a one-off script mapping old keys to places.
   Good: one format afterwards. Bad: a write to production data that needs the owner's yes, and it
   cannot know the role a hidden entry was seen under.

## Decision

Option 2 for URLs, and prefs converted when they are read rather than by a script.

**The place map** (`lib/admin/nav.ts`, `PLACES`): each place lists its pages; the first one the
role may open is where the sidebar link goes.

| Place | Pages (tabs) | Key |
|---|---|---|
| Aujourd'hui | `/admin` | `today` |
| Boîte | `/admin/requests` (also `/admin/demandes`, `/admin/reviews`) | `inbox` |
| Devis | `/admin/quotes` | `quotes` |
| Commandes | `/admin/orders` (also `/admin/commandes`) | `orders` |
| Atelier | Production `/admin/production`, Livraisons `/admin/deliveries`, Agenda `/admin/calendar` | `atelier` |
| Clients | `/admin/clients` | `clients` |
| Stock | Matériaux `/admin/stock`, Achats `/admin/stock/commandes`, Fournisseurs `/admin/stock/suppliers` | `stock` |
| Catalogue | Produits `/admin/produits`, Boutique `/admin/boutique`, Tarifs `/admin/boutique/prix`, Promos `/admin/boutique/promotions` | `catalogue` |
| Finances | Factures `/admin/invoices`, Tableau de bord `/admin/dashboard` | `finances` |
| account menu | SAV `/admin/sav`, Journal `/admin/journal`, Réglages `/admin/settings` | — |

- Every page stays in Cmd-K and the "g then a letter" keys, which list pages, not places.
- Roles are unchanged: a place shows when the role may open at least one of its pages, and a tab
  shows only when the role may open that page (`lib/admin/permissions`).
- Reviews move from Clients to Boîte, as the spec groups them; the page itself does not change.
- The bottom phone bar keeps four places per role, then "Plus".

**Prefs version 2** (`lib/admin/prefs.ts`): `admin_prefs.nav` becomes `{ v: 2, hidden, order }`
with place keys. A row without `v: 2` is read through `migratePrefs(old, role)`:

- A place is hidden when every one of its pages that the role may open was hidden. A person who
  hid Production but kept Livraisons still sees Atelier; Production then shows as its tab.
- Order: each old key becomes its place, and the first time a place appears sets its rank.
- Keys for SAV, Journal and Réglages are dropped: those pages are no longer in the sidebar.
- The next change the person makes saves version 2. Until then the old row stays as it was, so
  going back to the old code (a revert) still reads it.

## Consequences

- No database change, no migration, no script on the live database.
- Old bookmarks and saved views keep working because no URL moved.
- The sidebar has two groups: the six daily places, then one folding section "Gestion"
  (key `gestion`) with Stock, Catalogue and Finances. On the folded rail that section is one icon
  with a flyout (CON-94); the six daily places are icons of their own.
- The `adm-ui` cookie may still name old section keys (`ventes`, `prix`, ...); unknown keys are
  ignored, so a folded old section has no effect.
- A later slice that wants place URLs can still add them with redirects; this ADR does not prevent it.
