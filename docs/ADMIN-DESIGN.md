# Admin design system

Status: 2026-11-26. Source of truth for every screen under `/admin` (D27). Replaces the look in
`docs/specs/2026-11-18-admin-design.md`; its words rules and pill meanings carry over. The public
site, the client's private link and the PDFs are out of scope.

> **Being replaced, slice by slice.** `docs/specs/2026-12-15-admin-ux-review.md` (CON-180) wins wherever the two disagree: workflow nav, full-width layout, record template with a facts rail, inline save, one primary per view, the device's own font, and a look inspired by Shopify's admin (grey canvas, white cards, small motion). Each slice (CON-189, then CON-181 to CON-187) rewrites the matching section here when it lands.

**Being replaced (2026-12-03).** The admin is moving to Astryx components, Tailwind 4, Bklit charts and
`motion`, one area per pull request: see ADR `architecture/decisions/0004-admin-ui-stack.md` and the
spec `specs/2026-12-03-admin-redesign.md`. New screens use the shared kit in `components/admin/ui/`
(PageHeader, StatusStepper, DataList, Sheet, ActionMenu, MotionList, StickyAction, ListSkeleton),
and `primaryLook`, `quietLook`, `fieldLook` and `cardLook` (`looks.ts`) for a plain `<Link>`, `<button>`,
`<input>` or form section that is not a kit component.
Screens not yet rebuilt keep the rules below until their area ships.

The admin is a work tool. It is used all day at a desk in the office and one-handed on a phone in
the workshop and the van, sometimes in bright light with dusty hands. Every choice below serves
three things: read the state at a glance, find the next action without thinking, finish it fast.

## 1. Principles

1. **State first.** Status, lateness and money are the loudest things on any screen; decoration is
   the quietest. The admin is black and white (ADR 0011): ink marks the current nav item, the
   primary button and focus; colour is kept for state.
2. **One next action.** Each page and each detail header has one primary button, named verb + object.
3. **Density by place.** Desk: 40 px rows, tables, side panels. Phone: 56 px rows, cards, sheets,
   actions in the thumb half.
4. **Calm motion.** Motion explains where something came from or went. Nothing animates on load or
   scroll. Everything is interruptible and off under reduced motion.
5. **Words over colour.** A status is always a word; colour only reinforces it.

## 2. Tokens

Three layers: primitive values, semantic roles, component tokens. Components use semantic or
component tokens only; a raw hex in a component is a bug (`node scripts/check-admin-tokens.mjs`,
added in A0, fails on one). All tokens are prefixed `--a-` and live in `app/admin/tokens.css`.

### 2.1 Colour (semantic, with contrast on the surfaces it sits on)

| Role | Light | Dark | Use | Contrast (light / dark, worst surface) |
|---|---|---|---|---|
| `--a-ground` | `#F7F7F7` | `#111111` | page | — |
| `--a-surface` | `#FFFFFF` | `#1A1A1A` | tables, cards, inputs, sheets | — |
| `--a-surface-2` | `#F0F0F0` | `#232323` | table header, hover row, chips | — |
| `--a-line` | `#E5E5E5` | `#333333` | borders, dividers | — |
| `--a-ink` | `#171717` | `#F2F2F2` | text, primary button fill | 15.7 / 14.0 |
| `--a-ink-2` | `#525252` | `#C4C4C4` | secondary text | 6.9 / 9.0 |
| `--a-ink-3` | `#666666` | `#A3A3A3` | meta text, 13 px min | 5.0 / 6.2 |
| `--a-brass` | `#171717` | `#F2F2F2` | nav marker, progress fill (non-text); name kept, value is ink | — |
| `--a-brass-ink` | `#171717` | `#F2F2F2` | accent text, focus ring | 15.7 / 14.0 |
| `--a-ok` | `#276B3F` | `#7FCB9E` | success text | 6.0 / 8.2 |
| `--a-warn` | `#92400E` | `#EBAA63` | attention text | 6.6 / 7.8 |
| `--a-bad` | `#A33A2B` | `#F2907F` | error, late | 6.1 / 6.8 |
| `--a-info` | `#1E5A8A` | `#93BDE3` | links, info | 6.7 / 8.0 |
| `--a-practice` | `#B45309` stripe | `#EBAA63` stripe | practice mode bar | non-text |

Visited links: `--a-info` → `--a-ink-2` with underline kept. Selection: ink at 25 % alpha. Caret:
`--a-brass-ink`. Scrollbars: `--a-line` thumb on transparent track. Dark theme follows the system;
`[data-theme="light"|"dark"]` on `<html>` forces it (profile setting). The choice (Auto, Clair, Sombre) lives in the `adm-theme` cookie (path `/admin`, one year; Auto clears it), read by the admin root layout so the first byte already carries the theme and nothing flashes. Desk: three segments in the profile area; on the 64 px rail, one button that cycles them. Phone: an "Affichage" section in Plus (`lib/admin/theme.ts`, `ThemeSwitch.tsx`).

### 2.2 Status pills

Word always present; text on tint ≥ 4.5:1 in both themes (checked: worst 5.6 light, 6.5 dark).

| Status | Light text / tint | Dark text / tint |
|---|---|---|
| Nouvelle, Brouillon | `#4A4540` / `#EEECE9` | `#C9C0B8` / `#2E2824` |
| Devis envoyé | `#1D4ED8` / `#E8EEFC` | `#93BDE3` / `#1B2733` |
| Confirmée, Acompte payé | `#7A5A2E` / `#F4ECE1` | `#D9B47E` / `#33291D` |
| En fabrication | `#92400E` / `#FCF0E3` | `#EBAA63` / `#33261A` |
| Prête | `#0F6B5C` / `#E2F3EF` | `#7FD1BF` / `#18302B` |
| En livraison | `#1E5A8A` / `#E3EEF7` | `#93BDE3` / `#1B2733` |
| Livrée, Payée, Émise | `#276B3F` / `#E5F2EA` | `#7FCB9E` / `#1C2E23` |
| Annulée, Perdue, Avoir | `#5E534C` / `#EEECEA` | `#C9C0B8` / `#2E2824` |
| En retard (added beside any status) | `#A33A2B` / `#FBE9E6` | `#F2907F` / `#3A1F1A` |

### 2.3 Space, radius, elevation

- Space: 4, 8, 12, 16, 24, 32, 48 (`--a-s1` … `--a-s7`). Gaps between targets ≥ 8.
- Radius: 8 controls and chips, 12 cards, tables and sheets, 999 pills. Nothing else (ADR 0016).
- Surfaces (ADR 0016): frame (top bar, sidebar) `--a-chrome`, canvas `--color-background-body`, white cards on it.
- Elevation: cards keep their 1 px `--a-line` plus `--shadow-card` (1 px below). One shadow for floating layers (menus, palette,
  sheets, toasts): `0 8px 24px rgb(0 0 0 / .12), 0 2px 6px rgb(0 0 0 / .08)` light,
  `0 8px 24px rgb(0 0 0 / .5)` dark plus a 1 px `--a-line` border.

### 2.4 Type

The device's own UI font (San Francisco, Segoe UI, Roboto; ADR 0011), weights 400, 500, 600 only.
`font-variant-numeric: tabular-nums` on every number, money, date, quantity and reference.
The "Interya" wordmark is the same face at 600; no brand typeface in the admin.

| Token | Size / line | Weight | Use |
|---|---|---|---|
| `--a-t-meta` | 13 / 18 | 500 | meta, table secondary line, chips |
| `--a-t-body` | 15 / 22 desk, 16 / 24 phone | 400 | body, table cells, inputs (16 on phone: no iOS zoom) |
| `--a-t-strong` | same as body | 600 | names, amounts in tables |
| `--a-t-h3` | 17 / 24 | 600 | panel and card titles |
| `--a-t-h2` | 20 / 28 | 600 | section titles |
| `--a-t-h1` | 24 / 32 | 600 | page title |
| `--a-t-figure` | 28 / 34 | 600 | home money line figures only |

No all-caps, no letter-spaced eyebrows. The sidebar has nine places named after the work (ADR 0021): a page or a group, both as one row with an icon. Groups start folded. Each group folds from its whole row, chevron at the end (CON-86, CON-134); the group holding the current page never folds. `[` folds the whole sidebar to its icon rail, where each section is one icon with a flyout of its entries (CON-94). Both are kept per device in the `adm-ui` cookie (ADR 0007).
More space above a heading than below it (24 / 8).

### 2.5 Motion

| Thing | Duration | Curve |
|---|---|---|
| Hover, press, pill colour | 120 ms | `cubic-bezier(.2,0,0,1)` |
| Menu, palette open | 160 ms opacity + 4 px rise | same |
| Sheet (phone) in / out | 240 / 180 ms | spring-like `cubic-bezier(.32,.72,0,1)`; drag to dismiss follows the finger and keeps release velocity |
| Toast in / out | 180 / 140 ms | ease-out |
| Row expand | 160 ms height | ease-out |

Every transition starts from the current value (no jumps when interrupted). `prefers-reduced-motion:
reduce` sets all durations to 0 except opacity fades of 80 ms. Skeletons never shimmer.

## 3. Layout

| Width | Shell | Lists | Detail |
|---|---|---|---|
| < 768 | top bar (title, one action) + bottom bar (5 slots by role, D23), safe-area padding | cards, 56 px min height, sticky filter row | one column; sticky bottom action bar (WhatsApp, Appeler, primary) |
| 768–1023 | same as phone | cards in two columns where content is short | one column, two-column forms |
| 1024–1439 | sidebar collapsed to 64 px icons; the link list scrolls; each label appears level with its icon on hover or keyboard focus (fixed-position, so the scroll box does not clip it) and stays in the accessibility tree | table | main + 320 px side column |
| ≥ 1440 | sidebar 240 px | table + optional 400 px preview panel (click row: preview; Enter: open) | main + 320 px side column, full width; forms 880 px, reading text 72ch |

Page anatomy (all widths): h1 + count, primary action right; one toolbar row (search, filter chips,
saved views, sort); content. Never two tab rows.

## 4. Components

Each has one implementation in `app/admin/ui/`. States listed are required.

**Button.** Primary (ink fill, surface text), secondary (surface, line border), quiet (text only),
danger (secondary with `--a-bad` text; opens a confirm). Heights: 36 desk, 44 phone, 56 for primary
actions on workshop and delivery screens. States: hover (surface-2), active (1 px down), focus (2 px
`--a-brass-ink` outline, 2 px offset), disabled (`--a-ink-3` text, no pointer, `aria-disabled` with the
reason in a tooltip/description), busy (a spinner over the label, width locked, focus kept).

**The button rule (CON-182, spec D10).** One view has one solid ink button: the next step.
- Everything else is outlined (`quietLook`) or text only. Two steps that look equally important
  means nobody chose: pick one, and put the rest in "…".
- A dialog or a sheet is a view of its own: its confirm button may be solid too.
- Deleting or cancelling is outlined in the error colour (`dangerLook`), never solid on a page.
- WhatsApp is outlined like any other button; only its icon is green (`WhatsAppIcon`). A solid
  green button is louder than the next step.
- `RecordLayout` applies it by itself: its `primary` is data, not a node, so there can only be one.
  The request, order and quote pages follow it (CON-183, CON-184).

**Record page (CON-182, spec D4).** `RecordLayout`, tried at `/admin/preview/record` (not served in
production). Header: back link, name, status in a word, one primary, at most one outlined second
action, "…". Then the facts, then the work.
- From a 1024 px window the facts are a 320 px rail on the right that stays in view. Below that, or
  when the parent has less than 640 px to give (a split view), they are a compact block above the
  main column, two across on a phone. The layout fills the width its parent gives it.
- The facts come before the main column in the page itself, so Tab and a screen reader meet where
  the record stands before the work on it, at every width.
- Each standing fact is there once (CON-131). One that changes is an `InlineSelect` or an
  `InlineInput`; one that is only read is a `RecordFact`.
- "Envoyer ▾" (`send`, CON-183) holds every way of sending the record to the client: WhatsApp,
  e-mail, PDF. It is one outlined button between the primary and "…", and absent when there is
  nothing to send. Calls, notes and the rest stay in "…".
- A primary that leaves the admin (wa.me, `tel:`, `mailto:`) is `{ href, external: true }`; its
  `onSelect` still runs, so the reply is logged as the app opens. Only a web address opens a new tab.
- On a phone (below 768 px) its buttons are one bar at the bottom of the screen, in place of the tab
  bar (CON-186, spec D13): the primary, and "…", which there also holds the second step and the
  ways of sending. The way back is in the header. `shared.css` does the swap; `--adm-tabbar-h` is the
  height of whichever bar is there, so toasts and save bars stay above it. What the bar opens is
  brought into view. The client card does the same with `StickyAction`.
- `intro` sits under the title, full width: the reply state, a form the primary opened.
- A change that sends something to the client (an order's step e-mails it) is not a field that
  saves itself: it is the primary, or a choice in the facts that asks first (`ConfirmDialog`).

**List and record side by side (CON-185, spec D5 and D9).** `SplitView`, on the Boîte and Commandes.
- From a 1280 px window a click, or j / k, opens the record beside the list, which keeps its place.
  Enter and Ctrl+click still open the record's own page. Escape closes, and the row has the focus
  back; a menu, a dialog or a field answers Escape first.
- The address holds it: `?fiche=C-2026-0301`, next to the list's own query (`lib/admin/split.ts`). The
  record's tab there is `onglet`, because `tab` is an old address the lists still redirect.
- Narrower than 1280 px there is no pane: rows open their page, and so does a `fiche` link.
- The pane shows the record's own page, not a copy: the page's body is in `[number]/record.tsx`.
  `usePane()` tells a record it is in the pane; `useNarrowList()` tells a list it is the narrow one,
  and then it shows what a phone shows.
- When the main action is done, the page calls `pane.advance("…")`: a toast says it, and the next row
  opens. On the record's own page nothing moves: the person sees what they just did.

**A draft that saves itself (CON-184, spec D8).** `useDraftSave`, for a whole form written over
minutes: the quote editor. No Save button.
- It saves 800 ms after the last change, one write at a time, and at once when the page is left.
- The status line says "Brouillon enregistré · il y a 3 s", or "Pas enregistré : <raison> · Réessayer".
- The save carries the version it started from. Changed elsewhere, nothing is written: the page says
  who, and "Recharger" is the way out.
- Amounts come back from the server with each save. While one is on its way they are greyed; the
  page never works one out.
- Anything that acts on the record (sending it) waits for `clean`.

**A field that saves itself (CON-182, spec D7).** `InlineSelect`, `InlineInput`, or the
`useInlineSave` hook for another control. No Save button.

| State | What the person sees |
|---|---|
| Saving | the new value at once; a spinner on the label's line after 300 ms |
| Saved | toast "Statut → En cours" with "Annuler", 6 s; the time stops while it is hovered or focused |
| Undone | the old value, toast "Annulé" |
| Refused, or no answer | the old value, red outline, "Pas enregistré : <raison>" and "Réessayer" under the field |
| Offline | the field disabled, "Hors ligne · les changements reprendront à la reconnexion" above the page. Nothing is queued: a change made as the line dropped waits for "Réessayer" |

- Writes of one field go one at a time. A click made while an undo is still in flight shows at once
  and is sent when the server has answered (CON-178).
- Text saves on Enter or when the person leaves the field, not on each key; Escape drops it.
  A date picked in the calendar also saves by itself after a second.
- Not for a change that cannot be undone, or that sends something to a client: that needs a confirm
  dialog.

**Input, select, textarea.** Visible label above, help text under the label, error under the field
in `--a-bad` with an icon and `aria-describedby`. Height 36 desk / 44 phone. Right `inputmode` and
`autocomplete`. Money inputs right-aligned with "MAD" suffix; phone inputs show `+212` prefix.

**No field a non-technical person cannot fill.** The atelier runs the admin, not a developer. A value
only a machine reads (an address, a code, an id) is never the field staff fill: they set it with the
tool that makes it and see the result in plain words. The raw value sits folded under "Avancé", for
the rare hand edit. Example: a product's 3D setting is set in the studio itself ("Régler en 3D", the
studio in a sheet, "Garder ce réglage") and reads "Ovale, 60 × 120 cm, sans cadre, rétroéclairé,
salle de bain"; the studio address is under "Avancé" (CON-137, `lib/admin/config3d.ts`). Codes in a
select read as words ("Néon LED", not `neon`).

**Table.** `<table>` with `th scope`, sticky header on `--a-surface-2`, 40 px rows, zebra none, hover
row `--a-surface-2`, selected row ink 8 % tint. Columns: checkbox, reference (tabular), primary name
(strong) with secondary line, status pill, money right-aligned, date, chevron. Sort: header button
with `aria-sort`. Keyboard: `j`/`k` or arrows move a focus ring between rows, `x` toggles, `Enter`
opens, `Shift+click` range. Bulk bar replaces the toolbar when ≥ 1 row is selected: count, actions
(assign, status, export), "Tout désélectionner". Paging: "Précédent / Suivant" with "1–50 sur 268".

**Card (phone list).** Name (strong), reference + pill row, one line of what matters next, age right.
Whole card is the link. No coloured fills; lateness = "En retard" pill + red date.

**Filter chip and saved view.** Chip = 32 px desk / 40 px phone, `--a-surface-2`, active = ink border
+ check. Saved views are chips on the left of the toolbar.

**Views: list, board, cards (CON-87, ADR 0007).** One kit in `components/admin/ui/views/`, tried at
`/admin/preview/views` (not served in production). The address holds the view
(`?view=&q=&f=field:value,…&sort=-key&group=`); the last layout per page is remembered in the
`adm-ui` cookie. A page defines its setup with `defineView` in a module of its own (e.g.
`spec.ts`) and imports it in both its server page (`parseView`, then load rows) and its client part
(`ListToolbar`, `ViewTable`, `ViewBoard`, `ViewCards`, `ViewEmpty`). The spec holds zod schemas, so it
never crosses from server to client as a prop: the server passes only the parsed query and rows.
Board cards move by drag (grip), by keyboard (Space, arrows, Space; Escape cancels; read out) and on
phone by "Déplacer vers"; the move shows at once and goes back if the save fails. Every row or card
link carries `dt-main` inside a `data-list` wrapper, so `<TableKeys />` gives `j`/`k`/`Enter`.

**One toolbar on every list (CON-185, spec D12).** `ListToolbar`, two rows.
- Row 1: tabs with counts. First one field of the list (Commandes by stage, Devis by state), then the
  saved views with a bookmark. They are links, so a tab can be sent or opened in a new tab.
- A count is what the tab would show with the search and the other filters as they are. The page's
  own `select` function works it out (`countTabs`, `savedTabs` in `lib/admin/views/tabs.ts`).
- The open tab is not repeated as a chip. Two values of the same field are no tab: the chips say them.
- Row 2: search, Filtrer, Trier, and Affichage, which holds the layout (Liste, Tableau, Cartes) and
  the grouping.
- Affichage can also hide columns (`hide=` in the address, CON-176) when the page lists them in
  `defineView({ columns })` and passes their labels to `ListToolbar columns`. Commandes does.

**Groups in a list (CON-133, Orders first).** A list may group too: `ListToolbar groupInList` shows the
group menu with an extra "Aucun groupe", and `ViewTable sections` draws one `<tbody>` per group with a
heading row (name, count, a money line if it matters). When the page groups by default, turning it
off writes `group=` (empty) so the choice survives a link and a reload. A section shows 50 rows and a
"Voir n de plus" button (none under 61 rows: no button for ten). A field the rows themselves supply
(a client, a supplier) takes `menu: false`: it filters and groups, its chip shows, but it stays out
of the Filter menu, which would list hundreds of names; a group heading links to "only these" instead.
`selectable(row)` leaves the box off rows that cannot be acted on (Orders: only ready ones). On phone
the table stays a table: columns hide (`hideOnPhone`) and the row's first cell says what was hidden
that matters (the client under the order number).

**Status pill.** 22 px desk / 26 px phone, radius 999, `--a-t-meta` 500, word required.

**Stepper (production).** Steps as a horizontal list on desk, vertical on phone; done (ink check),
current (ink ring + label), next (ink-3). Each step tap target ≥ 56 px on phone.

**Sheet.** Phone: from the bottom, grabber, max 92 % height, drag to dismiss, focus trapped, returns
focus. Desk: side panel 480 px from the right. Esc closes.

**Confirm dialog.** Only for destructive or irreversible actions (cancel order, issue invoice, undo
import, wipe practice). Title = the action as a question, body = what happens and what can't be
undone, buttons: danger verb + "Annuler". Focus starts on "Annuler". Typing the reference is required
only to wipe practice data or undo an import over 500 rows.

**Toast.** Bottom right on desk, above the bottom bar on phone; announced politely, without taking the
focus; 5 s, 6 s with an "Annuler"; past-tense verb ("Facture émise"), or "Statut → En cours" for a
field that saves itself, with "Annuler" when the change is reversible. Errors stay on the page, next
to what caused them; a toast carries one only when that place has left the screen.

**Empty state.** One sentence on what will appear, one primary action, and on first run a secondary
link to the matching import preset. No illustration.

**Skeleton.** After 300 ms only; same layout as the content; static `--a-surface-2` blocks.

**Command palette (Cmd/Ctrl+K, phone: "Rechercher").** 640 px centred on desk, full screen on phone.
Input on top; results grouped (Clients, Commandes, Devis, Factures, Demandes, Matériaux, Actions,
Aide) with the reference and status; arrows move, Enter opens, Cmd+Enter opens in a new tab;
recent items when empty; "Aucun résultat pour « … »" with create actions.

**Assistant panel (CON-335).** Beside the page on a desk (440 px, no scrim: the page stays usable), a tall sheet on a phone. Header, conversation, then chips and the question at the bottom, near the thumb.
- Rows a tool found are a card drawn by the screen: name, status pill, reference and two or three facts; the whole row opens the record. Five rows, then "Afficher les n autres".
- A refusal is a card too: what was not done, why, and the page to do it on.
- After a stop there is one button, and only when it can help: "Réessayer", "Nouvelle conversation", "Se reconnecter". A reached budget has none.

**Practice bar.** 4 px `--a-practice` stripe at the very top plus a "Mode entraînement" chip in the
top bar with "Quitter".

## 5. Accessibility contract

- Text contrast ≥ 4.5:1 both themes (values above); non-text UI ≥ 3:1.
- Focus visible on every control; skip link to `main`; landmarks `nav`, `main`, `aside`.
- Dialogs and sheets trap focus and return it to the opener.
- Saves announced in a polite live region; errors in an assertive one; field errors linked by
  `aria-describedby`.
- Targets ≥ 44 px on phone, both ways, checked on every page by `overflow-admin.mjs` at 390 px (≥ 56 px for workshop and delivery primary actions), 8 px apart.
- Every e2e screen check (`screenRules`) asserts no sideways scroll, target size on phone, focus ring
  and contrast of status pills.

## 6. Words

French first, English second (profile setting). Buttons: verb + object ("Émettre la facture",
"Annuler l'import"). Toasts: same verb in the past. Errors: what happened + how to fix ("L'ICE a 15
chiffres."). Page titles name the place ("Réglages · Utilisateurs", not "Réglages"). No arrows in
buttons, no "A · B · C" strings.
