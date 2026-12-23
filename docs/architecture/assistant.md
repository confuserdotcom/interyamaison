# The admin assistant: how one message is answered

Decided in ADR 0030, built in CON-333 (storage and caps) and CON-334 (this page). The panel comes with CON-335, changes with CON-337.

`POST /api/admin/assistant` takes `{ text, lang, conversation?, page? }` and answers with server-sent events: `conversation` (the id to send next time), `text`, `tool`, `result` (with `card`, the rows as data), `drop` (take back the words shown since the last tool), then `done` or `stop` (with a translated `message`). A refusal before the stream is JSON with a `message`. `lang` is sent because the language cookie is limited to `/admin`.

| File in `lib/admin/assistant/` | Holds |
|---|---|
| `prompt.ts` | The frozen words, `PROMPT_VERSION`, and `situation`: day, person, role, language, page |
| `tools.ts` | The tool list made from the commands, and `runTool`, the one place a tool runs |
| `core.ts` | The seven tools always loaded: `find`, `get`, `list`, `today`, `undo_lookup`, `preview`, `explain_refusal` |
| `records.ts` | What can be read: one entry per kind of record, with its capability and its few fields |
| `text.ts` | Results as short lines, 3,000 characters at most, client text marked as data |
| `loop.ts` | One turn: hold the cost, call, run tools, save, stop. Everything outside is handed in, so tests pay nothing |
| `cut.ts` | What a call that never finished can have cost: nothing when it was turned away (429, 529 and the like), its known input plus a high guess of the output when the stream was cut, unknown otherwise, and then the full hold stays (CON-432) |
| `request.ts` | The request to the model, and its weight for the caps |

## Rules that are easy to break

- **The beginning of the prompt is frozen.** Changing the prompt, or a command's label or input, changes bytes that every call shares: the cache is lost, and the API refuses conversations already open. `prefix.test.ts` fails until `PROMPT_VERSION` goes up; its steps are at the top of that file. Open conversations then answer "start a new one".
- **Only `read` commands run.** `runTool` checks the rung before anything else. The model sees the others so it can say what is possible.
- **A conversation is only added to**, and saved where it can go on: after an answer, or after a tool call with its result. It is sent again byte for byte, so messages are stored as `json`, never `jsonb`, which moves keys.
- **An answer that was cut or refused is dropped** and none of its tools run.
- **No phone, e-mail or street address** in `records.ts`. The one exception is `preview` of a message to send, which shows who gets it (CON-342 decides).
- `requests.draft_reply` is not offered: it would call an AI outside the caps, and the assistant writes drafts itself.

`draft_from_photos`, named in the issue as an eighth core tool, comes with CON-339: a tool that is always loaded and cannot work yet would cost tokens on every call.

## With the real API

`node scripts/assistant/cache-probe.mjs` counts a full tool result for free; with `--pay` it proves the cache with two paid requests (a few cents, the owner's yes first).
