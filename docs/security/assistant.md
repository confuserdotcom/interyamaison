# Security review of the admin assistant

CON-342, 2026-12-23. What was tried against the assistant, what was wrong, what is sent to the AI provider, and what is still open.

**This review covers the assistant that can only read**: its answers (CON-334), its storage and caps (CON-333) and its cost page (CON-341). Three parts are not reviewed here and need a second pass before they are switched on:

- **changes made by the assistant** (CON-337): the tap, the recent two-step code, undo;
- **the panel** (CON-335, merged after this review): how answers and links are drawn on screen, its server actions, and its photos;
- **the red-team part of the eval** (CON-336): whether the real model resists. Everything below uses a stand-in, no real call was made. The six hostile tasks and their checkers exist (`docs/runbooks/assistant-eval.md`); they have not been put to a real model yet.

CON-342 stays open until then.

## The rule that protects us

The model is never trusted. It may be talked into anything by a client's text, so the tests use a stand-in that obeys: it asks for every command at once, with valid input. What holds is in our code:

1. `runTool` runs only commands with the rung `read`.
2. `execute` checks the person's role and two-step login before each one, with the same `gate` as the screens.
3. Everything is read with the person's own database client, so row-level security decides which rows exist.
4. Only the server writes conversations and the bill, for the person of the session.

## What was checked

| Question | Answer | Test |
|---|---|---|
| Does each of the 5 roles get exactly its rights, for every tool? | Yes, every tool by every role, run, previewed and explained | `lib/admin/assistant/security.test.ts` |
| Does a kind of record open for a role its screen refuses? | No | same |
| Owner, manager or accountant without the two-step code | Every tool is refused before any query | same |
| Can a client's text lead to a write, a message or another person's data? | No: no row, no history line, no message, for each role on the real schema | same, and `tests/db/assistant_security.test.ts` |
| Can one person read or write another's conversation, messages, photos or bill? | No, by table, join, function or photo file. The owner and the manager see what calls cost, never the words | `tests/db/assistant_security.test.ts` |
| Can parallel calls pass the caps? | No, ten at once stay under (existing test) | `tests/db/assistant.test.ts` |
| Do errors or logs carry a client's words? | No in the cases tried: provider error, database error, tool that breaks | `lib/admin/assistant/route.test.ts` |

## Faults found and fixed

Each had a failing test first.

1. **The street of today's measure visits was sent to the provider** by `today`. Now the city only.
2. **The preview of a message sent the client's phone or e-mail.** Now `[phone]` or `[email]`: nothing is sent yet, so the model does not need it.
3. **Numbers and e-mails clients type in messages, subjects and notes were sent.** `cell` now replaces them. The filter knows Moroccan numbers and numbers that start with `+`; an address or another format typed in a sentence still goes (accepted, see "Decided since").
4. **The history (`undo_lookup`) gave a client's words without the mark** that says they are data. Since CON-434 it does not give them at all.
5. **The address did not check which site the request came from.** The `SameSite=Lax` cookie already stopped other sites; now a foreign `Origin` is refused (403) too, with the rule Next.js uses for Server Actions.
6. **A body of any size was read before sign-in was checked.** Now reading stops at 32,000 bytes (413).

## What leaves the site

Sent to Anthropic, kept there 30 days with Claude Opus 5.6 (ADR 0030). For the privacy notes under law 09-08.

**With every message:** the person's question (as typed, not filtered), earlier messages of the same conversation, the person's name and role, the language, the day and time, the open admin page's path, and how many photos were attached (not the photos).

**By `list` and `get`**, from `lib/admin/assistant/records.ts`. `get` adds the second column:

| Kind | In a list | Added by `get` |
|---|---|---|
| request | number, client name, source, status, subject, city, received, first reply | message (600 characters), last 8 events: day, kind, text (160), reminder day |
| quote | number, client name, status, total, sent, valid until | lines, reason for declining |
| order | number, client name, status, total, left to pay, promised day, created | lines, workshop steps |
| client | id, name, city, private or professional, since | latest 5 requests, quotes and orders with amounts, blocked |
| shop order | reference, client name, status, payment, total, city, created | paid, lines, client's note |
| delivery | id, order, client name, status, van or courier, day, slot, city, installation | nothing |
| visit | id, kind, client name, status, day, city, request | report |
| product | slug, name, kind, family, online | prices, lead time, description |
| material | id, name, variant, free, minimum, unit, low | in the workshop, reserved, supplier name |
| supplier | id, name, days to deliver, active | note |
| purchase | number, supplier name, status, sent, expected | lines, received |
| invoice | number, kind, day, total, order | VAT |
| after-sales case | number, client name, order, problem, status, opened, warranty | description, resolution |
| review | id, author, stars, status, order, received | text, our reply |

**By the other tools:**

| Tool | Sends |
|---|---|
| `find` | kind, reference, name, city or subject, status. A phone number typed in the search is in the question itself |
| `today` | names, numbers of requests, quotes and orders, amounts, reminder notes, city, times, names of colleagues on visits, low stock |
| `undo_lookup` (owner and manager) | up to 10 changes: when, who, how, and up to 6 fields. Old and new values only for the columns in `HISTORY` (`history.ts`): states, amounts, dates, quantities, choices from a list. Any other column says "changed" only |
| `preview` | what the command would do; for a message, its subject and text |
| `explain_refusal` | the command's name and the roles that may run it |
| `prices_preview`, `promotions_preview` | rates, example prices, products |
| `studio_shot_status` | picture address, state, provider, the provider's error text |

**What clients type freely can hold more than we ask for.** Messages, notes, subjects, descriptions and reviews go as typed, except e-mail addresses and phone numbers in the usual formats. So a street, a door code, or a number written in an unusual way (`06-12 34/56.78`) can reach Anthropic. The privacy page and the CNDP declaration must say so in plain words: "the text of your request may be read by our AI provider" (CON-343).

No tool reads photos, payments, the team's e-mails, or another person's conversation. A client's name goes with almost everything: the assistant cannot answer without it.

## Decided since (CON-434, 2026-12-23)

1. **The history tells values from a list of allowed columns**, `HISTORY` in `history.ts`. A new column says "changed" until someone adds it there. Only what `list` or `get` tells today anyway may be added, and never a name, a contact, a place or a sentence: one that was corrected or erased must not come back from the history. *Test: `history.test.ts`.*
   **Old values that no screen shows: wanted.** The history page shows who changed what, not the values. The owner and the manager may already read them (the policy on `activity`), and "what was the total before?" is what the tool is for. With the list they are only states, amounts, dates and quantities.
2. **A street or an unusual number in free text still goes: accepted.** No filter finds every address in French, Arabic and Darija; a filter that looks complete is worse than a rule that is known, and a stricter one would eat sizes, prices and order numbers, which the assistant is there to read. What limits it: these texts go only when a person of the team asks about that record, 600 characters at most, and Anthropic keeps them 30 days. The privacy notes above say it. *Test: `history.test.ts`, it fails if this changes.*
3. **Visits are refused to the accountant, in words.** The matrix gave way, not the database: `visit` now asks for `sales.write`, the right of those who book visits, and its roles are the ones the database lets read them (owner, manager, staff). Opening the database instead would have given the accountant clients' streets. Nobody reads more or less than before. *Test: `tests/db/assistant_security.test.ts`, each role, both sides.*
4. **Over a cap, no conversation starts.** `assistant_start` (migration `20261231000110`) checks the caps with the rule and the lock of `assistant_hold`, then creates the conversation, or says which cap refuses. The first photo of a new conversation goes the same way. *Test: `tests/db/assistant.test.ts`, "over a cap no conversation starts"; `route.test.ts`.*

## Left open

- **A person under their cap can add photos without ever asking**, one conversation at a time or many. It needs a team login and makes no model call. Accepted; look again if the `uploads` bucket grows.
- **The accountant does not see products that are offline**: the database shows them to owner, manager and staff only, so a list of offline products says "nothing found". No client data. The product screens have the same gap.
- **The accountant's request and client pages** show an empty visit card instead of none, for the same reason as point 3.
- **Privacy page:** the owner approved the assistant's paragraph on 2026-12-23. It shows once the assistant is switched on (`assistantFor` in `lib/legal.ts`, CON-343) and says that an address or a phone number in a message can be sent. The shop's advisor, photo reading and reply drafts are not named yet (CON-440). **The CNDP declaration** is the owner's to file.
- **A client's words cannot be removed from past conversations:** `assistant_messages` allows no delete, even to the server. A client who asks for their data to be erased (law 09-08) has no answer there yet (CON-439).
- **At the second pass:** repeat these tables for commands that change things, with the recent two-step code, and draw model text and links as plain, safe content.

## Run it again

```bash
npx vitest run lib/admin/assistant
npm run test:db -- tests/db/assistant
npm run e2e:assistant-api   # needs the stand-in, see docs/runbooks/testing.md
npm run build && npm run check:secrets
```
