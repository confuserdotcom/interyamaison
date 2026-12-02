# Admin: client reminders

What the client hears without anyone typing it. Three new automations, switched on in Réglages, Automatisations.

| Key | When | Default |
| --- | --- | --- |
| `balance_reminder` | Delivered, still owing: N days after delivery, then once more 7 days after the first went out, then never again | N = 3 (1 to 60) |
| `delivery_reminder` | The evening before a van delivery, from the chosen hour (Oujda time) | 18h (8 to 20) |
| `visit_reminder` | The evening before a measure visit or a showroom appointment | 18h (8 to 20) |

Courier deliveries are left out: the courier calls the client. Cancelled or on-hold orders, cancelled visits, demo and blocked clients are left out. A first balance reminder not sent within 30 days of delivery is dropped; a second is not sent past 60 days.

## How it goes out

- The hourly job (`/api/cron`) reads `client_reminders(now)` beside `automation_due(now)`. `automation_due` is left as it is, because other work patches its body.
- Each item goes through `toClients`: free WhatsApp inside the client's 24-hour window, else e-mail, else it is given back.
- What is given back shows on the home page in "Rappels à envoyer". It is read through `reminders_todo()`, which returns only rows with a phone and never returns e-mail addresses. Each row has a wa.me link with the text ready and an "Envoyé" button.
- "Envoyé" calls `reminder_sent_by_hand(key, subject)`. It records the send in the ledger only if the item is due now, so neither the job nor the card sends it again.
- The ledger `automation_sends (key, subject)` keeps each reminder to a single send. Subjects:
  - balance: `<order>:1`, `<order>:2`;
  - delivery: `<delivery>:<planned_on>`;
  - visit: `<appointment>:<local start>`.
- A delivery or visit that is moved gets a new subject, so it is reminded again.

## Messages

French or English, from the client's language. Each message names the order or the visit, gives the amount left to pay where there is one, and links the client's own page (`/suivi/<token>`) when it has a live link. The visit message gives the client's address for a measure, or the showroom's address for a showroom visit.

## Access

- `client_reminders`: the service role only.
- `reminders_todo` and `reminder_sent_by_hand`: signed-in team members only.

## Tests

- Unit: `lib/automations/reminders.test.ts`, `lib/automations/run.test.ts`.
- DB: `tests/db/reminders.test.ts`, covering windows, hours, grants and marking by hand.
- E2E: `scripts/e2e/reminders.mjs` at 390 and 1440. The cron e-mails the client with an address once; the phone-only client shows on the card; the WhatsApp text is ready; "Envoyé" removes the row for good.

## Not in this

If paid WhatsApp templates are switched on, the three new templates need Meta approval first. Until then, outside the 24-hour window, the reminder falls back to e-mail or to the card.
