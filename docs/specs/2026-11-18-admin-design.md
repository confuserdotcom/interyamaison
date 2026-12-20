# Admin design: the look and the rules

Status: draft for review, 2026-11-18. Applies to every admin screen and the
client's private link. Companion to `2026-11-18-admin-panel-design.md`.

## What the admin is for, visually

A tool used all day on a phone in a workshop and a showroom, often one-handed,
sometimes with dusty fingers and in bright light. It must be read at a glance
("what needs me now?"), never look like the public site's editorial pages, and
still feel like Interya. One memorable thing only: the brass of the logo,
used sparingly for "this is where you are" and "this is the next step".

## Where the two design skills were used, and where not

- **ui-ux-pro-max** (generated "Interya Admin" with density 8, variance 3,
  motion 2). Kept: dense spacing scale for data screens, status colours
  green/amber/red with text labels, tables that become cards on phones,
  `inputmode` keyboards, funnel as stages with the percentage written out,
  44 px touch targets, 150–300 ms feedback, visible focus, reduced motion.
  Rejected: its blue palette and the Amatic SC / Cabin pairing (a hand-drawn
  display face is unreadable for numbers and off-brand), and its "oversized
  typography" style, which suits a landing page, not a work tool.
- **design-taste-frontend** (built for public company sites: heroes, photos,
  one section per screen, dealt moments). Its page plan, heroes and moments
  do not apply to a back office. Kept: one button pair, one card style, one
  radius scale, two boxes deep at most, text contrast, labels you can see,
  each error under its own field, buttons named verb + object, headings that
  name things, every control answers the pointer, nothing fades in on scroll,
  no violet, 44 px tap size with 8 px between targets, nothing past the screen
  at 320 px.

## Tokens

Names are fixed (the code uses them); values may be tuned after the first
screenshots.

| Token | Value | Use |
|---|---|---|
| `--ink` | `#2B211C` | Text, primary buttons (Interya espresso) |
| `--ink-2` | `#5E534C` | Secondary text (7.0:1 on white) |
| `--ink-3` | `#80766F` | Meta text, 13 px minimum (4.6:1 on white) |
| `--line` | `#E4E0DC` | Borders, dividers |
| `--ground` | `#F6F6F4` | Page background (neutral, not cream) |
| `--surface` | `#FFFFFF` | Cards, inputs, sheets |
| `--brass` | `#9C7340` | Current nav item marker, step progress, one highlight per screen |
| `--brass-ink` | `#7A5A2E` | Brass text and the focus ring (6.1:1 on white) |
| `--focus` | `#7A5A2E` | 2 px outline, 2 px offset |
| `--ok` / `--warn` / `--bad` | `#276B3F` / `#92400E` / `#A33A2B` | Success, attention, error text |

Status pills (text colour on tint, all ≥ 4.5:1, always with the word, never colour alone):

| Status | Text | Tint |
|---|---|---|
| Reçue | `#4A4540` | `#EEECE9` |
| Devis envoyé | `#1D4ED8` | `#E8EEFC` |
| Confirmée | `#7A5A2E` | `#F4ECE1` |
| En production | `#92400E` | `#FCF0E3` |
| Prête | `#0F6B5C` | `#E2F3EF` |
| En livraison | `#1E5A8A` | `#E3EEF7` |
| Livrée | `#276B3F` | `#E5F2EA` |
| Perdue / Annulée | `#5E534C` | `#EEECEA` |
| En retard (badge added to any status) | `#A33A2B` | `#FBE9E6` |

Spacing: 4, 8, 12, 16, 24, 32. Radius: 8 for controls, 12 for cards and
sheets, 999 for pills; nothing else. Shadow: none on cards (a 1 px `--line`
border); one shadow only, for sheets and menus that float.

## Type

- **Manrope** (already loaded by the site) for everything; weights 400, 500,
  600. `font-variant-numeric: tabular-nums` on every number, price, date and
  quantity, so columns line up.
- **Cormorant Garamond** only for the word "Interya" in the nav and on the
  client's private link title. Nowhere else.
- Scale: 13 (meta), 14 (table secondary), 16 (body, inputs: no zoom on iOS),
  18 (card titles), 20 (h2), 24 (h1), 32 (dashboard figures). Line height 1.5
  for text, 1.2 for headings. No all-caps labels, no letter-spaced eyebrows.

## Layout

- **Phone (under 900 px):** bottom tab bar with five items at most:
  Aujourd'hui, Demandes, Commandes, Livraisons, Plus (Plus opens stock,
  invoices, dashboard, settings). Safe-area padding at the bottom. The page
  title sits at the top with one primary action on the right.
- **Desk (900 px and up):** left sidebar 240 px with the same items listed
  in full; content up to 1200 px wide; detail pages split into the main
  column and a 320 px side column (client, payments, history).
- **Lists:** cards on phones (number, client, status pill, one line of what
  matters next, age); a table from 900 px with a sticky header, sortable
  columns and a checkbox column for bulk actions.
- **Detail pages:** header with number, client name, status pill and the
  single next action ("Envoyer le devis", "Marquer prête"). On phones the
  three reply buttons (WhatsApp, Appeler, E-mail) sit in a sticky bar at the
  bottom, each 44 px tall, icon plus word.
- **Board (production, orders):** one column per stage; on phones columns
  scroll sideways with snap, each 85 % of the screen wide so the next one
  shows; cards are the same as list cards.
- **Forms:** one column, visible labels, help text under the label, error
  under the field, the right keyboard (`inputmode` tel, numeric, decimal),
  `autocomplete` set; long forms get a sticky save bar at the bottom.
- **The client's private link:** same tokens, lighter: one column, a vertical
  timeline with dates in the left gutter, the current step in brass, done
  steps in `--ink`, future steps in `--ink-3`.

## Components (one of each)

Button (primary ink, secondary outline; destructive is the outline style with
`--bad` text and asks to confirm), icon button (always with a visible word on
phones or an `aria-label` when space forbids), input, select, textarea,
checkbox, segmented control (for 2–4 choices), status pill, late badge, card,
list row, table, sheet (bottom sheet on phones, side panel on desk), toast
(`role="status"`, 4 s, never for errors), empty state (one sentence on what
will appear and the action that makes it appear), skeleton (shown only after
300 ms), stepper (production steps), timeline (history and private link).

Icons: Lucide, 20 px, stroke 1.75, `currentColor`, always next to a word on
buttons. No emoji.

## Motion and sound

Superseded in part by ADR 0029 (CON-348): presses sink to 0.97, colours ease in 150 ms, toasts
and dialogs grow in, a refused field shakes once, and a few soft sounds (SND "piano" kit) mark
what was done. They can be turned off per device.

- Nothing enters on load or on scroll; no parallax; skeletons do not shimmer.
- Keyboard shortcuts and the command palette never animate.
- `prefers-reduced-motion`: all transitions off.

## Charts (dashboard, phase 8)

- Funnel: horizontal bars, one per stage, single brass ramp, count and the
  percentage from the previous stage written on each bar; the biggest drop
  in `--bad` text. A table version under a "Voir les chiffres" toggle.
- Money and requests over time: bars per week (not lines for fewer than
  12 points), tabular labels, no pie charts.
- Hand-written SVG, no chart library, so the admin stays light on phones.

## Words

French, plain, from the atelier's side. Buttons are a verb and an object
("Envoyer le devis", "Marquer livrée", "Couper l'accès"); the toast repeats
the same verb in the past ("Devis envoyé"). Errors say what happened and how
to fix it ("Le code a 6 chiffres."). Empty states invite the next action. No
"→" in buttons, no "A · B · C" meta strings (use separate labelled fields).

## Checks for every admin screen

At 390, 820 and 1440 px: no sideways scroll; every control 44 px tall with
8 px between targets; focus ring visible; text contrast ≥ 4.5:1; status never
by colour alone; works with reduced motion; no console errors. These run in
each phase's browser test.
