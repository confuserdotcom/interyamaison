# Admin commands

An admin action is written once, as a **command** in `lib/admin/commands/`, and every caller runs that same code: the screens today, the admin assistant and the MCP server later (project "Admin assistant", CON-328; decided in ADR 0030). A screen's server action only reads its form, calls the command and turns the answer into its message.

```
screen form ──> server action (reads the form) ──┐
assistant tool call (CON-334) ───────────────────┼──> execute(command, input, ctx)
MCP tool call (CON-344) ─────────────────────────┘        1. gate(): permission + second step, answered, never redirected
                                                          2. command.input: zod schema
                                                          3. command.run(ctx, input) ──> Supabase as the person (RLS)
                                                          └──> Outcome
```

## The shape

```ts
export const setProductOnline = command<{ id: string; active: boolean }, { id: string; active: boolean }>({
  name: "catalogue.set_online",   // domain.verb, stable
  cap: "catalogue.write",         // from lib/admin/permissions/matrix.ts
  rung: "tap",                    // read | undo | tap (decided 2026-12-20, D1)
  label: { fr: "...", en: "..." },
  input: z.object({ id: z.uuid(), active: z.boolean() }),
  async run(ctx, { id, active }) { ... return { ok: true, value: { id, active } }; },
});
```

Then add it to `COMMANDS` in `registry.ts`. `registry.test.ts` checks every entry: unique name, a capability from the matrix, a rung, a label in both languages, an input that can be described as JSON Schema (the assistant's tool list is made from it).

## The answer: `Outcome`

A command never redirects and never throws for a case the caller must handle. It answers one of:

| Outcome | Meaning | What a screen shows |
|---|---|---|
| `{ ok: true, value }` | done | its success state |
| `refused: "login" \| "denied" \| "mfa" \| "mfa-setup"` | not signed in, not this role, second step missing | screens keep `requireCan` before calling, so they normally never see it |
| `malformed: string[]` | the input is not the command's shape (old page, caller bug); paths only, never values | "Page périmée. Rechargez-la." or the screen's own word |
| `invalid, fields?, vars?` | the right shape saying something wrong; `vars` fills the message's `{placeholders}` | the message (translated first, then filled), and each field's message on its field |
| `conflict` | someone changed the record since it was read; nothing saved | the message |
| `confirm` | nothing saved yet: the person must see this (e.g. price changes) and send its key back | the confirm dialog |
| `failed` | database or service failed; safe to retry | the message |

`screenMessage(outcome, stale?)` in `screen.ts` gives the screen's one message for any outcome that is not ok.

## Rungs (D1, split by risk)

- **read**: changes nothing.
- **undo**: applies at once and can be undone (names, descriptions, photos, drafts, notes, statuses, stock moves and counts, planning a delivery). If nothing in the system takes it back, it is not `undo`: receiving or cancelling a purchase order is `tap`.
- **tap**: waits for the person's tap when the assistant asks for it (prices, promotions, publishing, payments, invoices, anything sent to a client). A command that can do any of these in one call is `tap`.

## Commands that send to a client (CON-330)

A command that sends something to a client (an e-mail, a WhatsApp message, the "order confirmed" message when a quote is accepted) carries `sends: true`. It must also:

- be `tap`;
- have a `preview(ctx, input)` that works out what would go out (address, subject, text) and sends and writes nothing. `previewOf(cmd, input, ctx)` in `execute.ts` runs it behind the same gate and input check as `execute`.

The commands that send today: the e-mail and WhatsApp replies on a request, the quote e-mail, accepting a quote, moving an order's step, ticking a workshop step, advancing several orders on the production board and moving a delivery (these four can tell the client of a new stage), e-mailing an invoice, and booking or moving a visit. `registry.test.ts` holds every `sends` command to this. `sends.test.ts` runs each preview with every sender replaced by a spy and fails if anything is sent or written. A new `sends` command must add its sample there.

Two rules keep a send from happening twice:

- When the message has left but the record of it failed, the answer is still ok, and says so (`unlogged`, `unmarked`). Answering `failed` would invite a second send.
- Work for after the answer (the client's message, a stock reservation) goes through `ctx.after(...)`, not the screen's own `after()`. That way the assistant does it too. `fakeCtx` keeps it in `deferred`; a test runs it with `await f.later()`.

## Messages with values

`invalid` and `conflict` both take `vars`: the message stays a French template ("{who} vient de modifier ce devis…") and the screen translates it before filling it. Helpers in `lib/` that speak through a `t` (`parseLines`, `refusal`) are run through `said()` in `said.ts`, which keeps the template and the values apart. `refusedBy(error)` turns a database refusal (quotes, orders, payments) into `invalid`, or into `failed` when there is nothing the person can do.

Screens whose messages come back already translated (quotes, orders, web orders) use `spoken(outcome)` from `spoken.ts`, the same as `screenMessage` but in the person's language. A command that names one field to correct answers `invalidField(field, message)` from `said.ts`.

## Moving a screen action onto a command

1. Write the command's tests first in `lib/admin/commands/<domain>/<name>.test.ts`, with `fakeCtx` from `tests/commands/fakeCtx.ts`: refused, malformed, invalid, conflict, failed, ok, and confirm where it applies.
2. Move the logic into the command unchanged: same checks, same queries, same French messages. Use `ctx.sb` for the database and `ctx.refresh` for `updateTag` / `revalidatePath`.
3. Turn the server action into a wrapper: `requireCan(...)`, read the form, `execute(cmd, input, await commandCtx())`, map the outcome to the screen's reply. Form-only conversions (local date to UTC, "70x100" to numbers) stay in the wrapper.
4. Keep the screen's replies word for word, and run the screen's e2e at 1440×900 and 390×844.

### Every action is a command, or says why not

`coverage.test.ts` reads every `"use server"` file of the admin. An exported action that does not run a command must be named there, in one of two lists: `SCREEN_ONLY` (the person's own access, settings, users, demo data, notifications, preferences, saved views, file uploads) or `NOT_YET` (real work still to move: journal articles, the client's link, search). A new action fails the test until its author decides. The same file checks that every command written is in the registry.

### Input the assistant can send cheaply

- The input is one `z.object` at the top, never a union: a tool's input schema must be an object. For "one or the other", make both fields optional and `.refine` that exactly one is set (see `prices/rates.ts`).
- **A save that writes the whole record requires every field.** A field left out would be saved empty. The materials, suppliers, purchase orders and a changed delivery answer `malformed` instead, and nothing is saved.
- Quantities and amounts are the text a person writes (`"2,5"`, `"1 200"`), so the same parser decides for the screen and the assistant.
- Batch where a person asks for many changes at once. `prices.preview` and `prices.publish` take either the whole set of rates (what the price editor shows) or `changes: [{ path, to }]`, so "glass +10 %" is a few numbers in one call, not 80.
- Preview and run build the draft with the same function, and a test proves that what the preview priced is what the run sends (`prices/prices.test.ts`).
- A message with a value in it stays a French template with `vars` (`"Le tarif « {field} »…"`), so the screen can translate it before filling it.

Worked examples: `stock/`, `purchases/`, `production/`, `deliveries/`, `orders/` (steps, payments, pay links, invoices, workshop, gallery, a batch of deliveries), `shop/orders.ts` (web orders), `visits/`, `reviews/`, `reminders/`, `aftersales/`, `requests/` (request page: notes, calls, e-mail and WhatsApp replies, status and owner, the AI draft, a request written down by hand), `quotes/` (draft saved by itself with `version`, e-mail with the PDF, accept, decline, revise), `clients/`, `leads/`, `catalogue/` (product page, photo sheet, starter catalogue), `shop/` (Réglages boutique: every field optional, so the assistant sends only what changes), `studio/` (queue a picture; the screen action starts it with `after()`), `prices/` (price editor, `boutique/prix/actions.ts`) and `promotions/` (`boutique/promotions/actions.ts`, whose screen takes its language as an argument: `promotions/words.ts` gives the English).

## Saying who asked: `via`

`activity.via` says how a change was made: `screen`, `assistant`, `mcp` or `system`. The database trigger `log_activity()` reads it from the request header `x-interya-via`; no header, or a value it does not know, is `screen`. A caller that is not a screen builds its context with `commandCtx("assistant")`, and every write of that command carries the label. "Réglages › Historique" shows it. It is a label for the owner and never decides what is allowed: anyone signed in can send that header.

A new table with a history needs its name in `RECORD` (`lib/admin/history.ts`); `history.test.ts` fails without it.

## What stays a screen action

An action that takes a file stays in its screen: `uploadProductPhoto` and `planShots` (the studio's source photo), the work photos of an order (`startPhoto`, `savePhoto`), of a visit (`startVisitUpload`, `saveVisitPhoto`) and of an after-sales case (`startCasePhoto`, `saveCasePhoto`), and a delivery's signature and arrival photo (`startUpload`, `saveDeliveryPhoto`). The assistant will get photos its own way (project "Admin assistant", milestone M2); the commands that follow take the stored address, not the bytes.
