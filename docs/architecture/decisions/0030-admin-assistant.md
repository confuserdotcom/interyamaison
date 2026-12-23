# 0030. The admin assistant: commands, a risk ladder, a small tool surface and a token budget

- Status: Accepted
- Date: 2026-12-22
- Decided by: the owner on 2026-12-20 for the risk ladder (D1) and for the MCP server coming last (D2), as recorded in CON-327; the developer session on CON-327 for the rest, inside those two
- Linear: CON-327 (project "Admin assistant")

## Context

The atelier wants to ask the admin for things in plain French ("qu'est-ce qui est en retard ?", "monte les miroirs ronds de 8 %") and have it done. That puts an AI model on a path to prices, payments and client data, and it changes how every admin action is written.

What is true on 2026-12-22:

- The commands layer exists (CON-328, `docs/architecture/commands.md`): 64 commands in `lib/admin/commands/registry.ts`, 4 `read`, 24 `undo`, 36 `tap`. Production, stock, purchasing and deliveries are not on it yet (CON-331).
- `requireCan` (`lib/auth/session.ts`) redirects a refused caller, which an assistant cannot use. `execute` answers `refused` instead, with the same rule (`gate`).
- The history table `activity` stores who changed what, not by which path (`supabase/migrations/20261118000001_foundation.sql`). Its trigger `log_activity()` has not changed since.
- A client can write anything in a request, a review or a message, and the assistant will read it. That text may try to give it orders.
- AI calls default to Claude Opus 5.6 (CON-414), which needs 30 days of data retention at Anthropic.

### Two questions tested first

Both were run on the local Supabase with a throwaway user and table, removed afterwards.

**1. Can we tell that the second step was done in the last N minutes?** Yes, from the token's `amr` list. The `totp` entry carries the time of the last code:

```
password only    aal1 [password 1797967423]                       iat 1797967423
after TOTP       aal2 [password 1797967425, totp 1797967425]      iat 1797967425
after refresh    aal2 [password 1797967425, totp 1797967425]      iat 1797967429
TOTP asked again aal2 [totp 1797967431, password 1797967425]      iat 1797967431
```

A silent refresh moves `iat` but not the `totp` time; only a new code moves that. So the check reads `totp`, never `iat`, and finds it by `method`, because the order of the list changes. `mfa.getAuthenticatorAssuranceLevel()` returns the same list as `currentAuthenticationMethods`.

**2. Can the history trigger read a request header?** Yes. A `security definer` trigger with an empty `search_path`, like `log_activity()`, reads it through `current_setting('request.headers', true)`:

```
header (none)    => via null
header assistant => via "assistant"
header forged    => via "forged"
direct SQL       => via null
empty setting, cast straight to json => ERROR: invalid input syntax for type json
```

The last line matters: an empty setting breaks the cast, and an error in this trigger would refuse the write it is recording. The trigger must use `nullif(current_setting('request.headers', true), '')::json`.

## Options

**Where the loop runs**

1. **Claude Managed Agents**: Anthropic runs the loop and keeps the sessions. Good: least code. Bad: our tools act with the signed-in person's own Supabase session, which must stay on our server; conversations with client data would be stored outside our database until deleted; beta.
2. **Our own loop on the Messages API**, in a Next route (chosen). Good: the person's session and row-level security apply to every tool; we stop the loop where a tap is needed; every call is counted before the next one. Bad: we write and test the loop.

**What the model can do**

1. **Drive the screens** through the UI SDK bridge of ADR 0005. Bad: slow, many tokens, and tied to markup.
2. **Write SQL or call the database**. Bad: goes around validation, the price rules and the confirmations.
3. **Call the commands** (chosen). The same checks as the screens, written once.

**How the model sees the commands**

1. **Every command loaded up front.** Bad: over 60 schemas read on every call.
2. **A few core tools loaded, the others found by tool search** (chosen). A tool that is found is appended to the conversation, so the cached start stays valid.

## Decision

The assistant is our own loop on the Messages API. It acts only through commands, as the signed-in person, and never holds more rights than they do.

### Commands

One shape for every caller: `{ name, cap, rung, label, input (zod), run(), preview() }`. A screen action is a thin wrapper around `execute`. `docs/architecture/commands.md` is the guide.

### Risk ladder (D1)

| Rung | What happens when the assistant asks for it | Examples |
|---|---|---|
| `read` | runs | search, late orders, stock level |
| `undo` | runs at once, with an Undo on its card | text, photos, drafts, notes, statuses that send nothing, stock moves |
| `tap` | shows a card; only the person's tap runs it | prices, promotions, publishing, payments, invoices, anything sent to a client or a supplier |

- **A command that can send a message is always `tap`**, whatever its subject. A workshop step or a delivery status that e-mails the client cannot be undone.
- **The second step** is asked where the capability asks for it, by the same `gate` as the screens. Where a fresh code is wanted (prices, CON-338), the rule is "a `totp` entry in `amr` younger than N minutes", checked on the server. N is set in CON-338.
- **A tap is a click on our card**, sent by the browser straight to the command. The words "oui, vas-y" in the chat are not a tap, and the model has no tool that counts as one.
- **What was shown is what runs.** The card's input is stored on the server when the card is made, and the tap sends only the card's id (CON-337).

### Never, at any rung

- Delete records.
- Manage users, roles, passwords or two-step login.
- Change the company settings.
- Send anything without a tap.
- Work out a price outside `priceFor` (`lib/shop/pricing.ts`).

These have no command, so there is no tool to misuse. The list of screen-only actions is kept by the registry test (CON-331).

### Text from clients is data

- Client text reaches the model only inside tool results, marked as written by a client. It never goes in the system prompt.
- Rules to the model go in the system prompt, or in a `role: "system"` message later in the conversation, never in a user turn.
- The defence is the ladder, not the prompt: if a client's message does fool the model, the worst it can do alone is a change that can be undone and that the Journal shows.
- CON-342 attacks this before launch.

### Tool surface

- 8 core tools always loaded, chosen in CON-334. The other commands carry `defer_loading: true` and are found with the tool search tool, which is itself never deferred.
- Tools are made from `COMMANDS`, in a fixed order. The list is never written by hand.
- The model's input is checked by the command's zod schema every time, whether or not the tool is `strict`.
- No tool runs unless the answer stopped with `tool_use`. An answer that stopped with `schema_enforcement_failed`, `refusal` or `max_tokens` is dropped, and the person is told.

### Tokens

- **Frozen start.** Tools and system prompt are the same bytes for everyone and are cached. The date, the person and the open page go in the messages, after the cached part. A test fails if the start changes between two calls.
- **Compact results.** Every tool result has a size budget. Past it, the result says how many rows are left and how to narrow the search; it never cuts silently.
- **Buttons cost nothing.** Apply, Undo and "show more" call the command directly, with no model call.
- **One task, one conversation.** A new task starts a new thread.
- **History is only added to.** Claude Opus 5.6 and Sonnet 5.6 answer 400 when earlier messages were edited, because their thinking blocks are tied to the conversation. Blocks are stored and sent back unchanged. This is also why `assistant_messages` allows no update and no delete (CON-333).
- **Capped per person and per day, and for the company per day** (CON-333), checked before every call. A refused call says so.
  The caps are in dollars, not in number of calls: one long call can cost as much as a hundred short ones. Each call first holds the most it can cost (`holdCall`), then is settled at what it did cost (`settleCall`), so two tabs cannot spend the same budget and a call that dies halfway still counts: at a high guess when Anthropic's documentation allows one (`cut.ts`, CON-432), at its full hold otherwise. Standard caps: $2 a day per person, $5 for the company. The owner changes them in Réglages, Assistant (`assistant_settings`, CON-341), without a deployment; `0` stops every call, and caps that cannot be read refuse the call. The day is Oujda's.

### Model and effort

- One model per conversation: the cache and the thinking blocks do not carry over to another.
- The model and the effort are chosen by the eval (CON-336) on **cost per completed task**, not on price per token. Until it has run, use the project default, `claude-opus-5-6`, with the effort written explicitly: its default is `medium`, and thinking cannot be turned off.

Prices per million tokens, checked 2026-12-22. `lib/ai/cost.ts` (CON-333) is the one place that holds them.

| Model | Input | Cache read | Output |
|---|---|---|---|
| Claude Opus 5.6 | $4.00 | $0.20 | $20.00 |
| Claude Sonnet 5.6 | $2.00 | $0.10 | $10.00 |
| Claude Haiku 5.5 (prompts up to 100K tokens) | $0.10 | $0.01 | $0.50 |
| Claude Haiku 5.5 (prompts over 100K tokens) | $0.50 | $0.05 | $2.50 |

A 5-minute cache write costs 1.25 times the input price. The shortest start these models cache is 512 tokens.

### The path in the history

`activity` gets a `via` column: `screen`, `assistant`, `mcp` or `system` (CON-332). The assistant's Supabase client sends `x-interya-via`, and the trigger turns any other value into `screen`.

`via` is a label for the owner, **not a security control**: anyone signed in can send that header from their own browser. Nothing may allow or refuse an action because of it.

### MCP server last (D2)

The Claude app gets the same commands through an MCP server only after the assistant has run in the admin (CON-344). Same registry, same ladder, same person's rights.

### ADR 0005 stands

The UI SDK bridge stays off in production. Only a later decision to let the assistant fill a form on screen would reopen that.

## Consequences

- Easier: one place holds each action's rules, for the screens, the assistant and MCP. Permissions need no second system.
- Harder: every new admin action must be a command or be on the screen-only list, with a rung chosen on purpose.
- We give up: conversations that remember other conversations, and switching model halfway.
- Client names, messages and photos the assistant reads are sent to Anthropic and kept there for 30 days with Claude Opus 5.6. The owner guide says so (CON-343).
- To do, in order: CON-331, CON-332, CON-333, CON-334, CON-335, CON-336, then M2 (CON-337 to CON-339), M3 (CON-340 to CON-343) and CON-344.
- To undo: remove the assistant's route and panel. The commands stay, since the screens run on them, and `activity.via` keeps its default.
