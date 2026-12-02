# Admin: invoices (phase 7)

## What it does
- **Réglages, Facturation** (manager): raison sociale, forme, siège, ICE (15 digits), IF, RC, patente, VAT rate, footer. Until the six legal mentions are filled, no invoice can be issued; the order page says so.
- **Order page, card "Factures"**: the team issues an invoice for the whole order, or one per received payment (deposit, balance). Buyer name, address and ICE are prefilled from the client, the last delivery address, or the client's previous invoice. A professional client must give an ICE.
- **Cancel** (manager only): a credit note (`AV-YYYY-NNNN`) of the same amount, with a reason. The invoice stays, marked cancelled. A new invoice can then be issued.
- **PDF**: made on first read, stored in the private `invoices` bucket, never regenerated (`pdf_path` set once). `/admin/invoices/{number}/pdf`, `?telecharger` to save.
- **E-mail**: the PDF goes to the client's e-mail from the order page; logged in `integration_events` and the order history.
- **Ventes, Factures**: the month's invoices and credit notes with totals (credit notes deducted), a CSV for the accountant (semicolons, decimal commas, UTF-8 BOM, credit notes negative, formula cells defused), and a ZIP of every PDF plus the CSV.

## Rules (in the database)
- Gap-free numbering per year: `F-YYYY-NNNN`, `AV-YYYY-NNNN`, from `invoice_counters` under lock.
- An issued invoice is frozen: seller, buyer, lines and amounts are copied at issue; a trigger refuses changes.
- Prices are TTC; HT and VAT are computed per line. Money in centimes.
- One live whole-order invoice per order, or per-payment invoices, never both. Money still held by a courier cannot be invoiced.

## Tests
- `tests/db/invoices.test.ts`: numbering, freezing, refusals, rights.
- `lib/invoices/*.test.ts`, `lib/pdf/invoice.test.ts`: settings parsing, amount in words, ZIP, CSV.
- `scripts/e2e/invoices.mjs` at 1440×900 and 390×844: settings with refusals, issue, PDF, staff rights, credit note, list, CSV, ZIP.
