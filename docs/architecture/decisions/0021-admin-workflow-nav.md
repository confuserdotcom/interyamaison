# 0021. The admin's nine places: same addresses, same entry keys, new grouping

- Status: Accepted (2026-12-16, built in CON-181)
- Date: 2026-12-16
- Decided by: the owner chose the workflow navigation with nine places (decision D3 in `docs/specs/2026-12-15-admin-ux-review.md`). Claude (Opus 5.5) chose how addresses and saved choices carry over. It writes nothing to a remote database.
- Linear: CON-181

## Context

- The sidebar has 20 entries. The owner chose nine places named after the work: Aujourd'hui, Boîte, Devis, Commandes, Atelier, Clients, then Stock, Catalogue and Finances. After-sales, Journal and Settings move to the account menu and stay in ⌘K search.
- Three things outside the code depend on today's navigation:
  - page addresses: bookmarks, e-mails, notifications and saved views (`admin_views`);
  - entry keys (`production`, `stock`, …): each person's hidden entries and order in `admin_prefs.nav` (CON-91);
  - section keys (`ventes`, `atelier`, …): the folded sections in this device's `adm-ui` cookie (ADR 0007).

## Options

1. **New addresses that follow the new places** (`/admin/atelier/production`), with redirects and a script that rewrites saved rows. Good: the address mirrors the menu. Bad: a redirect for every page, a write to the live database, and a risk of losing someone's choices, for no gain a person would notice.
2. **Keep the addresses and the entry keys, change only the grouping.** Good: every old link, bookmark and saved view works untouched, and saved choices still match because they are stored by entry, not by section. Bad: the address does not say which place a page belongs to.

## Decision

Option 2.

- No page address changes, so no redirect is needed. No entry key is renamed, so `admin_prefs` needs no migration.
- `lib/admin/nav.ts` describes the sidebar as ordered places. A place is one page or a group of pages. A group left with one page for a role shows as that page.
- A hidden entry stays hidden wherever it moved, the account menu included. The menu editor lists the account entries too, so they can be shown again.
- A person's order applies inside the list an entry now belongs to.
- Groups start folded, so the sidebar opens on nine rows. The group holding the open page is always unfolded. An artisan's Atelier starts unfolded, because it is their daily work. The `adm-ui` cookie gains an `open` list beside `closed`; an old cookie is still read.
- The phone keeps its bottom bar of four daily places per role, then "Plus".

## Consequences

- Nothing has to be run on the live database to ship this.
- Section keys `ventes`, `prix` and `pilotage` are gone and `finances` is new. An old key left in a cookie matches nothing and is ignored.
- Entry keys stay permanent: renaming one would make a hidden entry appear again.
- To undo it, revert the pull request. No stored data was changed.
