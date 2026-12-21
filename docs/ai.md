# AI in the admin and the shop

Everything that uses AI works without it. A key in Vercel turns a feature on, and removing the key turns it off. No code changes and no developer are needed for either. This page explains how it fits together, which keys exist, how to switch provider and what the owner has to buy.

## What uses AI, and what happens without a key

| Feature | Where | With a text key | With an image key | Without any key |
|---|---|---|---|---|
| Reply drafts | Admin › Demandes › a request › "Proposer une réponse" | Writes a reply from the request, the design and the conversation so far, in the client's language. The team edits it before sending. | – | The ready-written greeting (same as the WhatsApp button), still editable |
| Photo studio plan | Admin › Produits › Studio photo | Reads the owner's photo and plans 3 to 5 shots in the house style | – | Standard shot list built from the product |
| Photo studio pictures | Same page | – | Generates every shot in the house style, in the background | Each prompt is shown with a "Copier" button, to paste into any image tool |
| Shop advisor | `/fr/conseil`, `/api/assistant` | Answers questions (Anthropic key only: it uses Claude tool calls and the refusal fallback) | – | "Écrivez-nous sur WhatsApp" |
| Photo reading (shop) | `/fr/photo` | Rebuilds a mirror from a picture | – | The photo becomes a quote request |

After-sales cases (Admin › SAV) use no AI at all.

## Architecture

```
            screens (server actions)                 background
  ┌───────────────────────────────────┐   ┌─────────────────────────────────┐
  │ draftReply   studio plan / queue  │   │ runJob (after the response)     │
  └─────┬───────────────┬─────────────┘   │ drainJobs (cron, leftovers)     │
        │               │ insert ai_jobs  └──────────────┬──────────────────┘
        ▼               ▼                                ▼
   textAI()        (returns at once)                 imageAI()
        │                                                │
        ▼                                                ▼
  lib/ai/pick.ts  ── reads env only ──▶  provider adapter (lib/ai/providers/*)
                                         anthropic · openai · gemini · higgsfield
```

- **One door.** App code calls only `textAI()` or `imageAI()` from `lib/ai/index.ts`. A `null` answer means no key, and the caller uses its manual fallback. No screen knows which company answers.
- **Adapters.** Each file in `lib/ai/providers/` turns one company's API into the same two shapes (`TextAI.write`, `ImageAI.edit`, see `lib/ai/types.ts`). Errors become `AIError` with `service`, `message` and `retry`: whether trying again can help.
- **Choice of provider** (`lib/ai/pick.ts`), decided from the environment only:
  1. `AI_TEXT_PROVIDER` / `AI_IMAGE_PROVIDER` when set and that provider's key is present;
  2. otherwise the first provider with a key, in this order: text `anthropic, openai, gemini`; images `gemini, higgsfield, openai`;
  3. otherwise none, and every feature falls back.
  A named provider without its key is shown in red in Admin › Réglages › IA.
- **Prompts the manager can edit.** The rules for reply drafts and the studio's house style live in the `ai_prompts` table and are edited in Réglages › IA. An empty row means the built-in default in `lib/ai/prompts.ts`, so improvements to the defaults still arrive. Facts that change (hours, phones, city) are never written into a prompt. They are added from Réglages › Atelier each time.

## Speed: nothing waits for AI

- **Reply drafts** are one call of a few seconds, behind a button. The page itself never calls AI, and the rest of the request stays usable while the draft is written.
- **Studio pictures** take 10 seconds to several minutes, so they never run inside a click:
  1. the click inserts a row in `ai_jobs` (`queued`) and returns in milliseconds;
  2. `runJob` starts right after the response (`after()` from `next/server`) and claims the row (`running`);
  3. the screen polls the row and shows "En file…", "Création…", then the picture;
  4. a failure that may pass (rate limit, time-out, 5xx) puts the job back in the queue, up to 3 attempts; others end `failed` with a readable reason;
  5. the hourly cron (`/api/cron`, GitHub Actions, with Vercel's daily cron as backup) finishes anything left behind by a crash or a deploy. A `running` row older than 6 minutes counts as lost and is taken again.
- **Rate limits**: 60 drafts per person per hour. Beyond that, the ready-written message is returned with a note.

Only the service role moves a job, so a team member can queue work but can never write a result. A job only fetches photos from this project's own `products/studio/` folder (`ownPhoto` in `lib/ai/jobs.ts`), so a row can never make the server download an arbitrary address.

## Environment variables

All go in Vercel › Project › Settings › Environment Variables (Production, and Preview if wanted). Then redeploy (Deployments › … › Redeploy) so the new values are read. Never put a key in the code, the database or a chat message.

| Variable | Provider | Used for | Default model (override variable) |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | Anthropic (Claude) | Text: drafts, studio plan, photo reading, and the shop advisor (which needs this key) | `claude-opus-5-5` (`ANTHROPIC_MODEL`) |
| `OPENAI_API_KEY` | OpenAI | Text and images | `gpt-6.2-sol` (`OPENAI_TEXT_MODEL`), `gpt-image-2` (`OPENAI_IMAGE_MODEL`) |
| `GEMINI_API_KEY` | Google Gemini | Text and images | `gemini-3.5-flash-lite` (`GEMINI_TEXT_MODEL`), `gemini-nano-banana-2.1` (`GEMINI_IMAGE_MODEL`) |
| `HIGGSFIELD_API_KEY_ID` + `HIGGSFIELD_API_KEY_SECRET` | Higgsfield | Images only (both are needed) | `alibaba/qwen-image-3/edit` (`HIGGSFIELD_MODEL`) |
| `AI_TEXT_PROVIDER` | – | Force one text provider: `anthropic`, `openai` or `gemini` | – |
| `AI_IMAGE_PROVIDER` | – | Force one image provider: `gemini`, `higgsfield` or `openai` | – |

None of these may start with `NEXT_PUBLIC_`. `npm run check` fails the build if a key name ends up in browser files (`scripts/check-client-secrets.mjs`).

## Switching provider

- **Add a second provider**: add its key. If it comes earlier in the order above it takes over, otherwise nothing changes until you name it.
- **Choose one explicitly**: set `AI_IMAGE_PROVIDER=higgsfield` (for example) and redeploy.
- **Change model**: set the model variable, for example `GEMINI_IMAGE_MODEL`, and redeploy. Réglages › IA shows the provider and model in use.
- **Turn AI off**: delete the keys and redeploy. Every feature goes back to its manual path. Nothing breaks.
- **Add a new company**: write one file in `lib/ai/providers/` that returns a `TextAI` or `ImageAI`, add its key names and its place in the order in `lib/ai/pick.ts`, and a `case` in `lib/ai/index.ts`. No screen changes.

## The owner's steps: buying keys

One image key is enough for the photo studio. One text key is enough for the drafts and the advisor. Gemini covers both with a single key.

### Google Gemini (recommended to start: one key, text and images)
1. Go to aistudio.google.com and sign in with the atelier's Google account.
2. "Get API key", then "Create API key".
3. Turn on billing for the Google Cloud project it creates (Billing › link a card). Without billing, image generation is refused or heavily limited.
4. Send the key to the developer by a private channel, or paste it yourself into Vercel as `GEMINI_API_KEY`.

### Higgsfield (images, for a very consistent product-shoot look)
1. Go to cloud.higgsfield.ai and create an account with the atelier's e-mail.
2. Buy credits (Billing / Credits). The API uses credits, separate from the app subscription.
3. API Keys › create a key. You get a **Key ID** and a **Key Secret**. The secret is shown once.
4. Put them in Vercel as `HIGGSFIELD_API_KEY_ID` and `HIGGSFIELD_API_KEY_SECRET`, and `AI_IMAGE_PROVIDER=higgsfield` if a Gemini key is also present.

### OpenAI (text and images)
1. platform.openai.com › sign up › Settings › Billing › add credit.
2. API keys › "Create new secret key".
3. Vercel: `OPENAI_API_KEY`.

### Anthropic (best text: drafts, advisor, photo reading)
1. console.anthropic.com › sign up › Billing › add credit.
2. API Keys › "Create Key".
3. Vercel: `ANTHROPIC_API_KEY`.

**Spending.** Every provider lets you set a monthly limit in its billing page. Set one. Prices change often, so check each provider's pricing page. As an order of size, one studio picture costs a few cents to about 15 cents, and one reply draft costs well under a cent. Réglages › IA shows how many pictures succeeded or failed over the last 30 days.

## The house style

The studio prompt (Réglages › IA › "Style des photos du studio") fixes the light, background, framing and colour for every shot. That is what makes pictures from different days, and even from different providers, look like one catalogue. Change it there. The built-in version is `HOUSE_STYLE` in `lib/ai/photoStudio.ts`. Every generated picture is shown first: the team keeps or sets aside each one, and only kept pictures are listed for the product page. A manager still approves the product page before it goes live.

## Pictures made on the atelier laptop

The laptop's GPU can make studio pictures for free with an open model (Qwen-Image-Edit-2511 in ComfyUI). Gemini takes over when the laptop is off or busy. It also has a mode that keeps the product's own pixels, so the piece shown is the piece sold. Today it runs from the terminal and as a local service (`docs/runbooks/imagegen.md`). Connecting it to the admin's studio queue is planned in ADR 0033, and until then the admin uses the providers above.

## Testing

- `npm test` covers the provider choice, prompts and reply context without any network (`lib/ai/ai.test.ts`).
- `npm run e2e:aftersales` drives after-sales, reply drafts, Réglages › IA and the studio in a real browser at 1440×900 and 390×844. Run it against a server started **without** AI keys, so no credits are spent and every fallback is exercised. A key in `.env.local` wins otherwise, so blank them for that server: `ANTHROPIC_API_KEY= OPENAI_API_KEY= GEMINI_API_KEY= HIGGSFIELD_API_KEY_ID= HIGGSFIELD_API_KEY_SECRET= npx next start`. Next.js never overrides a variable that is already set, even to an empty value. With `E2E_AI_KEYS=1`, the script instead expects a provider to be shown.

## Files

- `lib/ai/index.ts` is the door (`textAI`, `imageAI`). `lib/ai/pick.ts` chooses the provider. `lib/ai/types.ts` holds the shapes and `AIError`.
- `lib/ai/providers/*` holds one adapter per company.
- `lib/ai/jobs.ts` is the background queue (`runJob`, `drainJobs`). The `ai_jobs` table is in `supabase/migrations/20261212000001_ai_aftersales.sql`.
- `lib/ai/prompts.ts` holds the default prompts. `lib/ai/getPrompt.ts` returns the manager's prompt or the default.
- `lib/ai/reply.ts` builds the reply-draft context. The action is `app/admin/(app)/requests/draftActions.ts`.
- The settings page is `app/admin/(app)/settings/ai/`.
