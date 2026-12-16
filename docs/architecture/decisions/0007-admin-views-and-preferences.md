# 0007. Admin views, layouts and sidebar choices: URL first, then a cookie, then the database

- Status: Accepted (2026-12-09). The owner asked for the option that is easiest to maintain and to scale; this is it, with one change from the first draft (see "Changed from the draft").
- Date: 2026-12-09
- Decided by: the owner (two new tables are a data-model change, on the "ask first" list in AGENTS.md)
- Linear: CON-85 (this ADR); carried out by CON-86 (sidebar), CON-87 (views kit), CON-89 (Clients layouts), CON-90 (saved views), CON-91 (sidebar customise)

## Context

- The owner wants each admin list (Clients first) to switch between layouts: a list, a board, cards. They want sections in the sidebar that fold, entries inside them that each person can hide, and a sidebar that folds to a rail of icons.
- Today nothing of this is remembered. `app/admin/(app)/Shell.tsx` draws every group of `lib/admin/nav.ts` open. Lists read a few filters from the URL, each page in its own way. The only admin preference kept is the theme, in the cookie `adm-theme` (`lib/admin/theme.ts`, Path `/admin`, one year), so the server renders the right theme with no flash.
- A choice can live in three places: the address bar, the device (cookie or localStorage), or the database. Each has a cost. Once people have saved views in a table, its shape is hard to change, so we decide before building.

## Options

1. **Everything in the database.** Good: follows a person everywhere. Bad: a round trip for every click on a filter; a link copied to a colleague does not open the same view; a new table for state that only matters for one visit.
2. **Everything on the device.** Good: no tables, no migrations. Bad: saved views cannot be shared with the team; choices are lost on a new phone; nothing is backed up.
3. **Each kind of choice in the place that fits it.** What is on screen goes in the URL. Comfort settings for this device (folded rail, folded sections, last layout per page) go in one cookie, so the server renders them with no flash. Only what is named, shared or must follow a person across devices goes in the database. Good: links work, no flash, tables stay small and few. Bad: three places to know about; this ADR is the map.

## Decision

Option 3.

**URL, the source of truth for what is on screen.** `?view=list|board|cards&q=…&f=stage:relancer,city:oujda&sort=-last&group=stage`. One pure helper, `lib/admin/views/query.ts`, parses and writes it with zod. An unknown or bad value falls back to the page's default and never errors. A copied link opens the same view.

**Cookie `adm-ui`** (Path `/admin`, one year, SameSite=Lax, same pattern as `adm-theme`): `{rail: boolean, closed: string[], views: {[page]: "list"|"board"|"cards"}}`. The folded rail, the folded section keys, and the last layout used on each page (read only when the URL has no `view`). One pure helper, `lib/admin/ui-cookie.ts`, reads and writes it with zod; a bad or old value falls back to defaults. A cookie, not localStorage, because the server must draw the sidebar the right width and the list in the right layout on first paint. It stays well under 1 KB: about twenty page keys at most.

**Database**, two tables, each with RLS and a `npm run test:db` test:

```sql
admin_views (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  page text not null,          -- 'clients', 'orders', …: a key from lib/admin/nav.ts
  name text not null check (length(name) between 1 and 60),
  query jsonb not null,        -- the parsed URL query; re-checked with the same zod schema on read
  shared boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now()
)
admin_prefs (
  user_id uuid primary key references auth.users on delete cascade,
  nav jsonb not null default '{}',  -- {hidden: string[], order: string[]}: keys from lib/admin/nav.ts
  updated_at timestamptz not null default now()
)
```

RLS:
- `admin_views`: a staff member reads rows they own, plus `shared` rows for a page they are allowed to open (checked with the same capability as the page). Only the owner of a row inserts, updates or deletes it.
- `admin_prefs`: a person reads and writes only their own row.

Hiding a sidebar entry never removes access. Rights stay in capabilities (`lib/admin/permissions`); a hidden page is still reachable by Cmd-K and by its URL.

**Client stage is not stored.** The Clients board groups by a stage worked out from requests, quotes and orders (`lib/clients/stage.ts`, CON-88), so it cannot go stale and nobody drags cards by hand. A hand-set stage would be a new column and a new ADR.

## Changed from the draft

- The last layout per page moved from localStorage (`adm-view:<page>`) into the cookie, now named `adm-ui`. Why: one device store instead of two, so one helper and one test; and the server knows the layout, so the page never draws a list and then swaps to a board.

## Why this scales

- Adding a list page costs no schema change: it gets a key in `lib/admin/nav.ts`, a zod query schema, and a layout entry in the cookie.
- The database holds only what must be shared or follow a person: a few rows per staff member. No write on every click.
- Every store has one owner module with a zod schema, so a renamed key is fixed in one place.

## Consequences

- Easier: every list gets layouts, filters and links the same way (CON-87); a link in WhatsApp opens the exact view; the sidebar renders folded with no flash.
- Harder: a URL key, once in saved views, must keep meaning the same thing. Renaming a filter needs a mapping in `query.ts`, and the zod schema drops what it does not know rather than failing.
- To carry it out: CON-86 (cookie `adm-ui`), CON-87 (`query.ts`, layout in `adm-ui`), CON-90 (`admin_views`), CON-91 (`admin_prefs`). Each table is created by the issue that first needs it, not before. Migrations run locally first; applying them to the demo or live database needs the owner's yes each time.
- To undo: the URL and device parts can change in one release. The tables can be dropped after exporting saved views; nothing else reads them.

## As built: saved views (CON-90, 2026-12-09)

- Migration `20261219000101_admin_views`. `view_page_cap(page)` maps a page key to the capability that opens it (`clients` → `sales.read`); the read policy uses it for shared rows. A trigger keeps `owner_id` fixed on update.
- `lib/admin/views/pages.ts` lists the pages that can be saved (`VIEW_PAGES`). Adding a page means one line there and one `when` in `view_page_cap`; `pages.test.ts` fails if the two disagree.
- `lib/admin/views/saved.ts`: a row's `query` is read back through the page's own `parseView`, so a dropped filter falls back to the default. A saved view's link always carries `view=`, so the device's remembered layout cannot change it.
- Server actions in `lib/admin/views/actions.ts` check the capability and the name again; RLS is the last word.
- UI: "Enregistrer la vue" in the view bar appears once the view differs from the default. Saved views sit under their page in the sidebar and the phone drawer (hidden on the folded rail). The owner gets a "…" menu: rename, share with the team, delete. A colleague's shared view only opens.
- Test: `npm run test:db` (`tests/db/views.test.ts`), unit tests in `lib/admin/views`, e2e `scripts/e2e/saved-views.mjs` at 1440×900 and 390×844.


## As built: each person's sidebar (CON-91, 2026-12-10)

- Migration `20261220000101_admin_prefs`: one row per person (`user_id` primary key, default `auth.uid()`), `nav jsonb`. RLS lets a person read, write and delete only their own row. `tests/db/prefs.test.ts`.
- `lib/admin/prefs.ts`: `parsePrefs` reads the row and falls back to the defaults on anything odd; `applyPrefs` runs after the role's sidebar is built, so it can only hide or reorder, never add a place the role may not open. A key no entry has any more is ignored. The page that is open never vanishes: a hidden entry shows greyed (`data-muted`) while its page is open.
- Order is kept inside each section; an entry never moves across sections.
- UI: account menu > "Personnaliser le menu" opens a sheet with every section; each entry has a switch, a drag handle and up/down arrows for the keyboard. Changes show at once and save after 400 ms; "Rétablir" empties `nav` (CON-97 keeps the row for the language).
- Not changed: the phone's bottom bar stays the role's, and `/admin/menu` still lists every place (it is the full map).
- Test: unit `lib/admin/prefs.test.ts`, db `tests/db/prefs.test.ts`, e2e `scripts/e2e/nav-prefs.mjs` at 1440×900 and 390×844.

## As built: admin language (CON-97, 2026-12-10)

- Two places, as this ADR's storage steps say: the cookie `adm-lang` (`Path=/admin`, one year, `Lax`) sets `<html lang>` on the first byte, and `admin_prefs.lang` (migration `20261221000101_admin_prefs_lang`, `fr` or `en`, nothing else) carries the choice to the person's other devices.
- Choosing: account menu > "Langue" / "Language". `setLang` in `app/admin/Providers.tsx` saves through the server action `saveLang` first (it writes the row and sets the cookie), then refreshes. Saving before the refresh stops the layout from reading the old cookie and switching back.
- Another device: `app/admin/(app)/layout.tsx` compares the saved language with the cookie; when they differ, Shell's `adopt()` sets the cookie and `html.lang` and redraws.
- Server pages read the language with `adminLang()` (`lib/admin/lang-server.ts`; `?lang=` still overrides for previews), client parts with `useAdminLang()`. Astryx's own words follow the same choice.
- "Rétablir" on the sidebar now empties `nav` instead of deleting the row, so the language stays.
- The layout reads the row with `select("*")`, so a database that does not have the `lang` column yet still returns the sidebar.
- Done here: the frame (sidebar, top bar, account menu, phone bar). Page bodies are CON-109 to CON-113.
- `lib/admin/strings-parity.test.ts` reads every `{ fr, en }` table under `app/admin`, `components/admin` and `lib/admin` and fails when one side lacks a key.
- Test: unit `lib/admin/lang.test.ts` and the parity test, db `tests/db/prefs.test.ts`, e2e `scripts/e2e/admin-lang.mjs` at 1440×900 and 390×844.

## As built: hidden columns (CON-176, 2026-12-16)

The address gains `hide=`, the columns a list hides, comma separated and sorted: `?hide=created,due`. A page offers it by listing its hideable columns in `defineView({ columns })`; the first column, the row's link, is never among them.

The address lists the hidden columns, not the shown ones (the issue first said `cols=`). A column added to a page later then shows by default, and a link or a saved view from before it stays valid. An unknown column in an old link is dropped, as with every other part of the address.

Saved views keep `hide`. On a phone the columns a phone already hides stay hidden. Commandes is the first page to offer it.
