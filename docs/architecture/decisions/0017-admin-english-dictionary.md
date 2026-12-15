# 0017. The admin in English: French in the code, one English dictionary keyed by it

- Status: Accepted (2026-12-15, built in CON-109 to CON-113)
- Date: 2026-12-15
- Decided by: the owner chose "both languages, French by default, English picked in the account menu" (2026-12-15). Claude (Opus 5.5) chose the mechanism. It changes no price, writes nothing to a remote database and adds no dependency.
- Linear: CON-109 (mechanism, inbox, orders, quotes, invoices, after-sales, clients), CON-110 (deliveries, workshop, stock), CON-111 (catalogue and shop), CON-112 (dashboard, settings, journal, reviews), CON-113 (sign-in, notifications, search, the shell).

## Context

- The admin was written in French. Some staff read English more easily, and the owner wants an admin "with words that are easy and do not spark confusion".
- ADR 0007 already stores each person's language (`admin_prefs.lang`, copied in the `adm-lang` cookie). Until now only the shell used it.
- The admin has about 2,200 distinct texts across roughly 300 files. A key-per-text scheme (`t("orders.cancel.title")`) would rename every text and make the French harder to read in the code, which is where the team reads it.

## Decision

1. **French stays in the code, wrapped.** A page writes `t("Annuler la commande")`. With French chosen, `t` returns the text as is. Nothing changes for a French reader.
2. **English lives in one dictionary keyed by the French**: `lib/admin/i18n/en.ts`, assembled from one file per area in `lib/admin/i18n/en/` (`shared`, `inbox`, `orders`, `quotes`, `invoices`, `sav`, `clients`, `deliveries`, `production`, `stock`, `catalogue`, `dashboard`, `settings`, `journal`, `reviews`, `notifications`, `auth`). The same French always gets the same English. A text used in several areas sits in `shared`.
3. **Where `t` comes from.**
   - Server page or server action: `const t = await adminT()` (`lib/admin/lang-server.ts`). In a server action it comes **after** the auth gate, so the gate stays the first statement (`lib/auth/serverActions.test.ts`).
   - Client component: `const t = useT()` (`app/admin/Providers.tsx`).
   - A helper in `lib/` takes `t: T = frT` (`lib/admin/i18n/core.ts`), so it stays usable from the public site and tests without the English bundle.
4. **Counts**: `t.n(count, "{n} commande", "{n} commandes")`. French puts 0 and 1 in the singular, English only 1.
5. **Texts made away from the page** (a status label in `lib/`, a message from a server action) are marked `fr("…")` where they are written, or their map is listed in `lib/admin/i18n/labels.ts`, and shown as `t(value)`.
6. **Placeholders** are `{name}`, filled from `string | number` values only.
7. **The test is the gate.** `lib/admin/i18n/i18n.test.ts` reads the admin's source. It fails when a `t("…")`, `t.n(…)` or `fr("…")` has no English, or when the English drops or adds a `{placeholder}`. `npm run check` runs it.
8. **What stays French on purpose.**
   - Numbers, money and dates keep the French format (`1 490 MAD`, `15/12/2026`), so figures read the same on every screen and in every PDF.
   - Anything a client receives (e-mails, WhatsApp texts, PDFs, invoices) follows the client's language, not the staff member's.
   - The confirm word `SUPPRIMER` on the demo page.
   - Raw database errors are never shown in either language: they are logged with `console.error("[area] …", error)`, and the page shows a plain message.
9. **Words** follow `docs/ADMIN-GLOSSARY.md`: one plain English word per idea, the same one everywhere.

## How to add a text

1. Write the French in the page, wrapped: `t("Nouvelle étiquette")`.
2. Run `npx vitest run lib/admin/i18n`. It lists every French text that has no English yet.
3. Add `"Nouvelle étiquette": "New label",` to the right file in `lib/admin/i18n/en/`, using the glossary's words.

## Alternatives refused

- **Keys instead of French** (`t("orders.cancel")`): every text renamed, and the code no longer reads as the screen does.
- **A library** (next-intl, i18next): a dependency for what is a lookup and a plural rule. Neither checks that every wrapped text has English, which is the part that matters.
- **English only**: the owner wants French to stay the default.

## Consequences

- A French text changed in a page needs its English key changed too. The test catches the miss.
- The English bundle (about 2,200 entries) is loaded by admin client components only. The public site never imports it.
