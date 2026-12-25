# The admin assistant: how one message is answered

Decided in ADR 0030, built in CON-333 (storage and caps), CON-334 (the route) and CON-335 (the panel). Changes come with CON-337.

`POST /api/admin/assistant` takes `{ text, lang, conversation?, page?, photos? }` and answers with server-sent events: `conversation` (the id to send next time), `text`, `tool` (with its `input`), `result` (with `card`, the rows as data, or `refused`, why a command did not run and the page to do it on), `drop` (take back the words shown since the last tool), then `done` or `stop` (with a translated `message`). A refusal before the stream is JSON with a `message`. `lang` is sent because the language cookie is limited to `/admin`.

| File in `lib/admin/assistant/` | Holds |
|---|---|
| `prompt.ts` | The frozen words, `PROMPT_VERSION`, and `situation`: day, person, role, language, page |
| `tools.ts` | The tool list made from the commands, and `runTool`, the one place a tool runs |
| `core.ts` | The seven tools always loaded: `find`, `get`, `list`, `today`, `undo_lookup`, `preview`, `explain_refusal` |
| `records.ts` | What can be read: one entry per kind of record, with its capability and its few fields |
| `history.ts` | What the history may tell: the columns whose old and new values are sent |
| `text.ts` | Results as short lines, 3,000 characters at most, client text marked as data |
| `loop.ts` | One turn: hold the cost, call, run tools, save, stop. Everything outside is handed in, so tests pay nothing |
| `door.ts` | The request comes from our own page, and is not too long |
| `cut.ts` | What a call that never finished can have cost: nothing when it was turned away (429, 529 and the like), its known input plus a high guess of the output when the stream was cut, unknown otherwise, and then the full hold stays (CON-432) |
| `request.ts` | The request to the model, and its weight for the caps |
| `access.ts` | Who has the assistant: `ASSISTANT_OPEN_TO` |
| `panel.ts` | The stream as turns on a screen, a past conversation as turns, what to offer after a stop. Pure |
| `cards.ts` | The rows in the person's words: titles, columns, the few facts per row, and the chips. Pure |

## Who has it

`ASSISTANT_OPEN_TO=owner`, then `team`. Left out, nobody: no button, and the route answers "not switched on". A key alone is not enough, because the site's own advisor uses the same `ANTHROPIC_API_KEY`. How it is switched on, in order: `docs/runbooks/launch.md`, step 9.

## The panel

`app/admin/(app)/assistant/`: `Assistant.tsx` (its place in the frame, Cmd/Ctrl+J; the rest loads on first use), `Panel.tsx`, `Cards.tsx`, `useAssistant.ts` (one conversation and its stream), `actions.ts` (all that needs no model).

- **The screen draws the rows, the model never retypes them.** A new kind or column in `records.ts` needs its word in `cards.ts`; `cards.test.ts` fails without it.
- **Chips, "show more" and "read again" cost nothing.** `readCard` runs the same read command as the model's tool, as the person, and calls no model.
- **A past conversation comes back without its rows**: only the messages are stored. Each old reading is a button that reads it again, so what shows is today's data, never an old list that looks current.
- **Photos** are made 1280 px at most in the browser, re-encoded on the server (no GPS position), and kept in the private `uploads` bucket under `assistant/<conversation>/`. The model does not see them yet: it is told how many there are and that it cannot see them, and the panel says so too. CON-339 reads them.

## What people are told

- **The team's guide** is a help article, `/admin/aide/assistant` (`lib/admin/help/assistantGuide.ts`), linked from the panel's header. It says only what is true today, so a pull request that gives the assistant something new changes it too.
- **The public privacy page** names this processing as soon as someone has the assistant (`assistantFor` in `lib/legal.ts`): the same two settings, read when the site is built.

## Rules that are easy to break

- **The beginning of the prompt is frozen.** Changing the prompt, or a command's label or input, changes bytes that every call shares: the cache is lost, and the API refuses conversations already open. `prefix.test.ts` fails until `PROMPT_VERSION` goes up; its steps are at the top of that file. Open conversations then answer "start a new one".
- **Only `read` commands run.** `runTool` checks the rung before anything else. The model sees the others so it can say what is possible.
- **A conversation is only added to**, and saved where it can go on: after an answer, or after a tool call with its result. It is sent again byte for byte, so messages are stored as `json`, never `jsonb`, which moves keys.
- **An answer that was cut or refused is dropped** and none of its tools run.
- **No phone, e-mail or street address** in `records.ts`. `cell` hides the ones typed in a sentence, and a preview hides who gets the message. What each tool sends out is listed in `docs/security/assistant.md`: update it with `records.ts`.
- **The history tells values only for the columns in `HISTORY`** (`history.ts`). Add one only if it is a state, an amount, a date, a quantity or a choice, and `list` or `get` already tells it.
- **A conversation starts under the caps, like a call.** `startConversation` and `holdCall` go through the same check; over a cap the route answers 429 with `cap_person` or `cap_company`, before the stream.
- `requests.draft_reply` is not offered: it would call an AI outside the caps, and the assistant writes drafts itself.

`draft_from_photos`, named in the issue as an eighth core tool, comes with CON-339: a tool that is always loaded and cannot work yet would cost tokens on every call.

## With the real API

`node scripts/assistant/cache-probe.mjs` counts a full tool result for free; with `--pay` it proves the cache with two paid requests (a few cents, the owner's yes first).

Whether it does the work, and what a completed task costs, is measured by the eval: `docs/runbooks/assistant-eval.md`. The site always answers at effort `medium`; only the eval passes another one to `requestFor`.
