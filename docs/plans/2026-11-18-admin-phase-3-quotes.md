# Admin phase 3: quotes, orders and payments

Spec: `docs/specs/2026-11-18-admin-panel-design.md`, build order step 3.
Goal: a request becomes a priced quote, the quote becomes an order when the
client says yes, and every dirham paid is recorded until nothing is left.

## What is built

**Database** (`supabase/migrations/20261120000001_quote_enums.sql`, `…0002_quotes_orders.sql`)
- `quotes` (`DV-2026-0001`) and `quote_lines`; `orders` (`C-2026-0001`) and
  `order_items`; `payments`; `order_events` (the order's timeline). Numbers
  come from a counter row per kind and year, locked inside the transaction.
- Money is whole centimes. A line is quantity × unit price − discount; the
  deposit is a percentage rounded half up to the centime (the same rule in SQL
  and in `lib/money.ts`).
- Every change that touches several rows is one function: `create_quote`,
  `save_quote` (the draft and all its lines, refused when stale),
  `send_quote`, `revise_quote`, `accept_quote`, `decline_quote`,
  `record_payment`, `courier_paid`, `void_payment`, `change_price`,
  `cancel_order`. Each checks the caller itself.
- The team only reads these tables directly. Direct writes: an order's step,
  promised date and note (column grants), and notes in its timeline.
- Rules held by the database: a sent quote can't change (a new version keeps
  the old one, retired when the new one goes out); only the manager gives or
  changes a discount; accepting freezes the price into an order (a second tap
  returns the same order); a payment can't go past what is left; cash on
  delivery stays "with the courier" until it arrives; refunds, striking out a
  payment, changing the price (with a reason, never below what's paid) and
  cancelling (saying what happens to the money paid) are the manager's.
- The request follows: sending a quote counts as a reply and moves it to
  "Devis envoyé"; accepting moves it to the new status "Commandée".

**Admin**
- A request: a "Devis" card; "Faire un devis" starts a draft whose first
  line is the configurator design (its words, frozen with it), price to type.
- A quote: the line editor (label, detail, quantity, price, discount for the
  manager, type; quick Livraison and Pose lines), conditions (validity, lead
  time, deposit %, a word for the client) and live totals. Sending works only
  on the saved quote: WhatsApp with the whole quote written in, e-mail
  (Resend, or the mail app), or "Remis autrement". Then: the client accepts,
  refuses (with a reason), a new version, or send it again.
- An order: what is paid and what is left, the deposit, "Encaisser" (the form
  starts with the deposit due, then the balance), a WhatsApp reminder for the
  deposit or the balance, the payments with "Le coursier a payé" and the
  manager's "Barrer", the lines, the step and promised date (a stale save
  names who changed it), the manager's price change and cancel, the history.
- Lists: Commandes (En cours, À encaisser, Livrées, Annulées) and Devis, under
  one menu entry, with search. A client's card lists their quotes and orders
  and makes a showroom quote with no request.

## Choices that differ from the spec, and why
- **The PDF quote waits.** The spec names `@react-pdf/renderer`, a new
  dependency; it needs your yes before it is downloaded. Until then the quote
  goes out as a written WhatsApp message or e-mail with every line and total.
- **CMI moves to phase 4.** Its pay buttons live on the client's private link
  and in the quote e-mail of that phase; the payment table already takes the
  service's own id so a repeated call records nothing twice.
- **Suggested prices from rules** (proposed in the spec) wait for the
  catalogue (phase 11); prices are typed.
- **Prices are all taxes included** on quotes; VAT per line comes with
  invoices (phase 7).
- **Merging duplicate requests** still waits: with quotes on both sides it
  needs its own careful function.

## Tests
- `tests/db/quotes.test.ts` (24): numbering, lines and totals, stale saves,
  discounts (staff vs manager, never bigger than the line), sending, empty and
  expired quotes, versions, accepting once, deposit rounding, showroom quotes,
  refusals, payments past what's left, cash on delivery, future dates,
  refunds and strike-outs, the price and cancel rules, who reads and calls
  what, signed notes.
- Unit: amounts typed and shown, line parsing with the line named, totals,
  the design line, the quote and reminder messages, refusal wording.
- Browser (`npm run e2e:quotes`, 1440 and 390): the whole path described above.
