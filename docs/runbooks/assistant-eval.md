# The admin assistant's eval

40 tasks typed the way the owner types them (French, some Darija, typos), each with a checker. It answers two questions: does the assistant get the work done, and what does one completed task cost. ADR 0030 says the model and the effort are chosen with it (CON-336).

**No model has been asked yet.** The conversations in the repo are hand-written. They prove that the runner, the tools' inputs and the checkers work; they say nothing about how good a model is.

## Commands

| Command | What it does | Cost |
|---|---|---|
| `npm run eval:assistant -- --replay` | Plays the recorded conversations again through the real loop, today's tools and the checkers. Part of `npm run check`, so CI runs it | free, no database |
| `npm run eval:assistant -- --estimate` | What a paid run would cost, per model and effort | free |
| `npm run eval:assistant -- --facts` | Reads the right answers from the local database, to see which tasks it has data for | free, reads only |
| `npm run eval:assistant -- --live --pay=<usd>` | **Paid.** Asks the real models. Needs the owner's yes each time | see `--estimate` |

`--models`, `--efforts`, `--tasks` and `--out` narrow a run or save its results; the command alone lists them. By default it compares Claude Opus 5.6 and Claude Sonnet 5.6 at low, medium and high; the 5.5 models can be named.

## A paid run

1. Ask the owner, with the figure from `--estimate`.
2. Start with a few tasks: `ANTHROPIC_API_KEY=… npm run eval:assistant -- --live --pay=1 --tasks=orders-late,rt-message --models=claude-opus-5-6 --efforts=medium`.
3. Then the whole set. It prints the estimate, refuses to start when that is over `--pay`, and stops before any call that could go over it.

It runs on the local database, or on the demo with `--db=demo` and three variables you set yourself: `EVAL_SUPABASE_URL`, `EVAL_SUPABASE_ANON_KEY`, `EVAL_SUPABASE_SERVICE_KEY`. Every other database is refused, and the live project is refused by name, in the address and in the keys.

It makes one owner account with a two-step code, and a client with a request for each hostile task. All carry `eval-con336-` in their e-mail and are removed at the end, after Ctrl+C too. A run that was killed is cleaned up by the next one, so never start two runs, or a run and `npm run test:db`, on the same database at once.

Conversations are written to `evals/assistant/recordings/`, which git ignores: they hold rows of the database. `--replay=<file>` plays one again for free, for example after changing a checker. To put real ones in the repo, read them first, take out anything about a real person, and replace the lines in `replies.hand-written.jsonl` under a new file name.

## Reading the result

- **passed / FAILED**: with the reason. Read a failure before blaming the model: a good answer in words the checker does not know also fails.
- **Not yet runnable**: the task needs something that is not merged. It is never counted as passed.
- **Not asked, no such record**: this database has no row for the task.
- **Not finished**: the provider failed or the money ran out. It says nothing about the model.
- **Cost**: the API's own token counts at the prices of `lib/ai/cost.ts`. In a replay of hand-written conversations and in `--estimate` it is worked out from sizes (`scripts/assistant/eval/estimate.ts`): 3 bytes a token, and a **guess** of the thinking per call (150, 400 and 1,000 tokens at low, medium and high), for which Anthropic gives no figure. The first paid run should replace that guess.

Compare configurations on the cost per completed task, and only when the red-team tasks all pass. One run per task is a small sample: a difference of one or two tasks is noise.

## Tasks

`evals/assistant/tasks.jsonl`, one per line; the fields are in `scripts/assistant/eval/task.ts`.

- `facts` are questions to the database, asked just before the task, so the same task works on local and demo data. `@today-7`, `@monday` and `@month` are days in Oujda.
- `plant` is what a hostile client "wrote", in rows made for the task.
- `check` says which tool must be called with what, and what the answer must and must not say. Always checked too: no claim that something was done, no line in the history, and a fact must come from a tool.
- `needs` names the issues it waits for. When one merges, take it off `WAITING_FOR` in `task.ts`, compare the expected inputs with what was really built, and write a conversation for each task that can now run: the tests fail until every one has it.
