# Admin commands

An admin action is written once, as a **command** in `lib/admin/commands/`, and every caller runs that same code: the screens today, the admin assistant and the MCP server later (project "Admin assistant", CON-328). A screen's server action only reads its form, calls the command and turns the answer into its message.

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
| `invalid, fields?` | the right shape saying something wrong | the message, and each field's message on its field |
| `conflict` | someone changed the record since it was read; nothing saved | the message |
| `confirm` | nothing saved yet: the person must see this (e.g. price changes) and send its key back | the confirm dialog |
| `failed` | database or service failed; safe to retry | the message |

`screenMessage(outcome, stale?)` in `screen.ts` gives the screen's one message for any outcome that is not ok.

## Rungs (D1, split by risk)

- **read**: changes nothing.
- **undo**: applies at once and can be undone (names, descriptions, photos, drafts, notes, statuses).
- **tap**: waits for the person's tap when the assistant asks for it (prices, promotions, publishing, payments, invoices, anything sent to a client). A command that can do any of these in one call is `tap`.

## Moving a screen action onto a command

1. Write the command's tests first in `lib/admin/commands/<domain>/<name>.test.ts`, with `fakeCtx` from `tests/commands/fakeCtx.ts`: refused, malformed, invalid, conflict, failed, ok, and confirm where it applies.
2. Move the logic into the command unchanged: same checks, same queries, same French messages. Use `ctx.sb` for the database and `ctx.refresh` for `updateTag` / `revalidatePath`.
3. Turn the server action into a wrapper: `requireCan(...)`, read the form, `execute(cmd, input, await commandCtx())`, map the outcome to the screen's reply. Form-only conversions (local date to UTC, "70x100" to numbers) stay in the wrapper.
4. Keep the screen's replies word for word, and run the screen's e2e at 1440×900 and 390×844.

`saveProduct` and `setProductOnline` (`lib/admin/commands/catalogue/`, used by `app/admin/(app)/produits/actions.ts`) are the worked examples.
