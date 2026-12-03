# Admin redesign: audit, principles and plan

Linear: project "Admin redesign" (CON-39 to CON-43). Decision record: `docs/architecture/decisions/0004-admin-ui-stack.md`.
Owner asked on 2026-12-03 for a full rebuild of the admin's look and journeys: Astryx components, Bklit charts, Tailwind,
micro-animations, harsh judgment.

## 1. How the audit was done

- Local database with demo data, signed in as the seeded owner (`npm run db:seed-users`).
- `node scripts/e2e/audit-admin.mjs http://localhost:<port> 1440 900 <dir>` and again at `390 844`. It visits every admin
  page plus one detail page per list, saves a full-page screenshot and counts, per page: screens of scroll, cards,
  buttons, primary buttons, inputs, controls under 44 px, sideways scroll, console errors.
- Every screenshot was read by eye. Click counts below were walked on those screens.

## 2. Findings that cut across every page

Severity: **blocker** stops or misleads the user, **major** slows every day, **minor** is polish.

| # | Severity | Finding | Evidence |
|---|---|---|---|
| X1 | blocker | No button is ever primary. `admin.css` has no primary variant: every page has 0 primary buttons. The eye has nowhere to land; the only colour on a page is the green WhatsApp button, so WhatsApp looks like the main action everywhere, even when the job is "cash in". | metrics: `primary 0` on all 36 pages |
| X2 | blocker | The record's state is a `<select>` in a side card at the bottom ("Suivi → Étape → Enregistrer"). On phone it is 4 screens down on an order. Where an order stands and what comes next is never stated. | order and request detail screenshots |
| X3 | major | Same word, two places: "Demandes" (atelier) vs "Demandes boutique", "Commandes" vs "Commandes boutique". Shop pages are not in the nav at all; they hang off links at the bottom of Today. | `/admin/demandes`, `/admin/commandes` |
| X4 | major | No list has search, filters or paging. Suppliers: 65 rows, 6.5 screens, 395 inputs in the DOM (hidden edit forms per row), and the "new supplier" form is at the very bottom. Stock: 152 buttons on one page. Invoices 4.2 screens, reviews 8.4 screens (phone 10.6), deliveries 7 (phone 10.2). | metrics |
| X5 | major | Lists are cards with tiny 13 px meta text and an underlined link on the right ("Préparer un bon", "Tout voir"). Links styled as body text links are the main actions of rows. | suppliers, Today |
| X6 | major | Desktop sidebar is not full height and not sticky: on any long page it ends after one screen and the nav scrolls away. | every 1440 screenshot |
| X7 | major | Sign-out, theme switch and notifications sit in the main nav column as three big boxes, taking a third of the sidebar. Notifications is a page, not a panel. | sidebar |
| X8 | major | Desktop has no search entry point; search exists only as a phone tab and Cmd-K that nothing tells you about. | sidebar |
| X9 | major | Controls under 44 px on desktop: up to 144 on suppliers, 48 on invoices, 43 on clients, 33 on every list header. Fine on desk by rule, but it shows lists are built from inline links, not rows. On phone, suppliers (65), boutique (25), automations (12) fail the 44 px rule. | metrics `small` |
| X10 | major | Every section is a bordered card with the same weight, same title size, same padding. Nothing groups; nothing is secondary. | all detail pages |
| X11 | minor | Dates in the future/past are shown raw: "9259 j" without a reply, "Prévue le 20/02/2001" as a delivery for "today and tomorrow". Demo data is odd, but the UI should cap and humanise ("plus d'un an", "en retard de 25 ans" never). | Today |
| X12 | minor | Long text explanations live inside the work area on every card ("Les fichiers sont lus, jamais exécutés…", "Le client y voit les étapes…"). Useful once, noise every day: should be a hint or a tooltip. | order, request |
| X13 | minor | The phone order page puts "Envoyer sur WhatsApp" in a half-width button where the label is clipped. | order 390 |
| X14 | minor | The dashboard is 5.6 screens of hand-drawn charts with no hover, no compare and no period choice beyond the page. | `/admin/dashboard` |

## 3. Page by page

| Page | Screens 1440 / 390 | Verdict |
|---|---|---|
| Today `/admin` | 4.1 / 5.2 | Seven equal cards in a fixed order (requests, quotes, reminders, reviews, deliveries, visits, shop). 469 unanswered shown as 8 rows with "9259 j". Reviews to read (praise) sit above today's deliveries. No ranking, no "done" state. Rebuild as one ranked to-do list + agenda strip. |
| Requests list | 1.9 / 3.8 | No search, no tabs (new / waiting / answered), no source. |
| Request detail | 1.7 / 2.8 | Best page today: "Répondre" first. But three answer actions of equal weight (WhatsApp, Appeler, a text link "Noter un appel déjà passé", an AI button), then "Devis" and "Rendez-vous" as separate cards, status in a side select. Target: header with stage + one primary "Répondre sur WhatsApp", secondary in a menu, timeline below. |
| Shop requests / orders | 1 / 1 | Not in nav; empty pages with no hint of what arrives here. Merge into Inbox / Orders. |
| Quotes list | 1.9 / 4 | Hidden in nav; same flat list. Becomes a stage filter on Orders. |
| Quote detail | 1.4 / 2 | 10 buttons, no primary. "Changer ou renvoyer" is a card. |
| Orders list | 1.9 / 4.2 | No stage filter, no search, no money column. |
| Order detail | 2.1 / 4.3 | 12 cards, 19 buttons, 0 primary. Payment first (good) with two equal buttons. Stage is a select at the bottom of the right column. Target: stepper + one next action + tabs. |
| Production | 3.3 / 8.7 | Board in four columns that stack on phone: 316 "à lancer" in one long column. Needs filters (late, this week) and a compact row. |
| Deliveries | 7 / 10.2 | Five sections stacked; "En retard 20" below "Prêtes 7". Late must be first. |
| Calendar | 1.2 / 2 | Week view fine; no add, no jump to date. |
| Invoices | 4.2 / 11.5 | Month groups, 48 inline links. Needs a table with filters and totals. |
| SAV | 1 / 1 | Empty list without a "new case" button. Dead end. |
| Reviews | 8.4 / 10.6 | 18 cards each with a form (18 inputs). Should be a list with a side sheet. |
| Clients list | 2.4 / 4.3 | No search on the list itself even though phone search is the main way to find a client. |
| Client detail | 1.3 / 2.2 | Fine content; six equal cards. |
| Stock | 4.8 / 11.8 | 152 buttons. Low stock not first. |
| Suppliers | 6.5 / 11.9 | 395 inputs, form at the bottom, rows with a link as the only action. |
| Produits | 1 / 1 | Short; ok. |
| Boutique settings | 3.1 / 4.7 | Settings for the shop living outside Settings. 25 small controls on phone. |
| Journal | 1 / 1.5 | Ok. |
| Dashboard | 5.6 / 8.1 | See X14. |
| Menu (phone "Plus") | 2 / 2.1 | A second copy of the nav as cards. Fine idea, should be the "Plus" sheet. |
| Search | 1 / 1 | One field, no recents, no hint of what can be found. |
| Notifications | 1 / 1 | A page; should be a panel from the top bar. |
| Settings (6 pages) | 1.5 to 7.9 / up to 14 | Team page 7.9 screens / 14 on phone. Automations 15 small controls. |

## 4. The 12 journeys

Clicks counted from the landing page (Today) to done, today vs target. "Screens" is scrolling past content to reach the control.

| # | Journey | Today | Target | What changes |
|---|---|---|---|---|
| J1 | Answer a new request | 3 clicks (nav, row, WhatsApp) + set status by select + save = 5 | 2 (Today row "Répondre" → WhatsApp; status moves itself) | Inline action on Today; status follows the action |
| J2 | Request → quote → send | 6 (request, Faire un devis, fill, save, send, back) | 4 | Primary "Faire le devis" on request; send from the quote header |
| J3 | Quote accepted → order | 4 (nav Devis is hidden: menu, quote, accept, open order) | 2 | Accepted quote shows "Créer la commande" as the one primary |
| J4 | Plan production | 4 + 3 screens of scroll on phone | 2 | Order tab "Fabrication"; board with filters |
| J5 | Plan and close a delivery | 5 (Livraisons, scroll past 3 sections, row, Prévoir, form) | 3 | Late first; plan in a sheet |
| J6 | Take a payment / payment link | 3 on desk, 3 on phone | 2 | "Encaisser" is primary when money is due |
| J7 | Make an invoice | 4 (order, scroll to Factures, legal mentions missing → settings, back) | 2 | Blocker states shown as one warning with the fix button |
| J8 | Confirm a web-shop order | 3 via a text link at the bottom of Today | 2 | Shop orders in Inbox "À traiter" |
| J9 | Open and close an SAV case | no way to open from the SAV page (dead end); from an order: 4 | 3 | "Nouveau cas" on SAV; from order "…" menu |
| J10 | Find a client by phone | desk: Clients, scroll, eyeball (no search) | 2 keystrokes: Cmd-K, type digits | Command palette with phone match |
| J11 | Restock a low material | 4 (Matériaux, find, Préparer un bon, form) on a 152-button page | 3 | Low stock first with "Commander" |
| J12 | Add a product | 3 | 3 | Same count, cleaner form |

## 5. Principles (binding for every admin page)

1. **Next action first.** A record shows where it stands as a stepper and one primary button for the next step. Everything else is secondary or in a "…" menu.
2. **One place per thing.** One Inbox, one Orders list, one Clients list. Where a thing came from is a chip, not a section.
3. **Find anything in two keystrokes.** Cmd-K (and a search field in the top bar on desk) finds clients, orders, requests and quotes by name, number or phone.
4. **Urgency is visible.** Late is red and first. Counts on nav entries and tabs.
5. **No dead ends.** Every empty state says what goes here and offers the button to start. Every success says what happened and offers undo where possible.
6. **Phone is first-class.** The atelier runs on phones: bottom bar, sticky primary action, sheets instead of modals, 44 px targets.
7. **Forms forgive.** Inline zod errors next to the field, input kept on error, clear saved state.
8. **Fast feel.** Optimistic status changes, skeletons rather than spinners, a `loading.tsx` per route.
9. **Accessible.** Keyboard everywhere, focus visible, labels for screen readers, reduced motion honoured. fr and en.
10. **Explanations are hints.** Long help text goes into a hint, tooltip or empty state, never above every form every day.

## 6. Motion

Library `motion`. All durations under 250 ms; `prefers-reduced-motion` makes them instant.

- Page content: 150 ms fade and 4 px rise.
- Lists: rows stagger in (20 ms step, max 8 rows); removed rows collapse.
- Status change: stepper dot fills, badge morphs (layout animation), toast slides in.
- Buttons: press scale 0.97; spinner inside the button while pending; check mark on success.
- Sheets: spring from the bottom on phone; scale and fade on desk.
- Counters on Today and the dashboard roll on first load.
- Tabs: sliding indicator (`layoutId`).
- Charts: Bklit enter animations; tooltip follows the pointer.

## 7. Navigation target

Five entries, filtered by role through `lib/admin/permissions/matrix.ts`:

- **Aujourd'hui**: one ranked to-do list (late, due today, soon), each row with its quick action; agenda strip for today's visits and deliveries.
- **Boîte de réception**: atelier requests, shop leads, shop orders to confirm, reviews, after-sales. Tabs À traiter / En cours / Tout, source chips.
- **Commandes**: atelier and web orders; stage filter devis, production, livraison, payé, SAV. Quotes, production and deliveries are views of this list.
- **Clients**
- **Plus**: Catalogue, Stock, Journal, Agenda, Tableau de bord, Réglages.

Top bar: search (Cmd-K), notifications panel, user menu (theme, sign-out). Old URLs redirect to their new home with the right filter.

The command palette is rebuilt with the shell, from today's `app/admin/(app)/CommandK.tsx` and `Palette.tsx`; it is not part of the stage 1 kit.

## 8. Stages

| Stage | Linear | Content |
|---|---|---|
| 1 | CON-39 | This audit; ADR 0004; Tailwind 4, Astryx, motion, Bklit set up for the admin only; shared kit in `components/admin/ui/` |
| 2 | CON-40 | Shell, navigation, Today, dashboard with Bklit, redirects |
| 3 | CON-41 | Inbox list and request detail |
| 4 | CON-42 | Orders list and order detail |
| 5 | CON-43 | Clients, Stock, Catalogue, Journal, Settings, sign-in; delete `admin.css` |

Each stage PR carries before/after screenshots at 1440×900 and 390×844 (rerun the audit script) and the click counts above.
