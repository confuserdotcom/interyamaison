# Sentry: error reports

Sentry receives the errors the site hits, in the browser and on the server, with client data taken out first. The code is in `instrumentation.ts`, `instrumentation-client.ts` and `lib/observability/`. ADR-free: it was set up in CON-105.

Project: organisation `interya`, project `interya` (platform `javascript-nextjs`), hosted in the EU (`ingest.de.sentry.io`).

## Who may do what

| Step | Anyone (people and AIs) | Owner only |
|---|---|---|
| Put the DSN in your own `.env.local` | yes | |
| Read, resolve or archive issues with the `sentry` CLI | yes | |
| Set or change the variables in Vercel | | yes |
| Create or revoke a Sentry auth token | | yes |

## Vercel variables

Set in Vercel, Project Settings, Environment Variables. The DSN is read at build time, so **redeploy after setting it**.

| Name | Value | Environments | Secret? | What it does |
|---|---|---|---|---|
| `NEXT_PUBLIC_SENTRY_DSN` | `https://794b29faeaf183ee921aa716dd5981e2@o4512572757049344.ingest.de.sentry.io/4512577284866128` | Production, Preview | No (public client key; it only lets a page send errors) | Switches reporting on. Without it nothing loads and nothing is sent. |
| `SENTRY_AUTH_TOKEN` | an **organisation auth token** from Sentry, Settings, Developer Settings, Organization Tokens | Production, Preview | **Yes**: mark it Sensitive in Vercel; never in the repo, a chat or a log | Uploads the build's source maps, so stack traces show our file names and lines instead of minified `chunks/_12i…js`. Without it the build is exactly as before. |
| `SENTRY_ORG` | `interya` | Production, Preview | No | Where the source maps go. |
| `SENTRY_PROJECT` | `interya` | Production, Preview | No | Where the source maps go. |

Nothing else is needed:

- **Environment** comes from `VERCEL_ENV` (server) and `NEXT_PUBLIC_VERCEL_ENV` (browser): `production`, `preview`, or `development` locally. Vercel sets both when "Automatically expose System Environment Variables" is on, which is the default.
- **Release** is the commit: `VERCEL_GIT_COMMIT_SHA`. The source-map upload uses the same value, so each error lines up with its maps.
- **Traces:** every trace in preview and locally, one in ten in production (`lib/observability/sentry.ts`), so the free quota goes to errors.

`npm run check:secrets` fails if `SENTRY_AUTH_TOKEN` ever reaches the browser files.

## Turn it on locally

Put the DSN line in `.env.local` (never committed), then `npm run build && npx next start`. Errors arrive with environment `development` and no release. That is expected: the SDK logs "Discarded session because of missing or non-string release", and errors are still sent.

## Read and tidy issues

The `sentry` CLI (v4.8+) must be signed in (`sentry auth login`, done by the owner).

```bash
sentry issue list interya/interya                 # unresolved, last 90 days
sentry issue list interya/interya --period 24h -f # fresh, last day
sentry issue view INTERYA-1                       # one issue, with its trace
sentry issue resolve INTERYA-1
```

## Server `console.error` is an error report (CON-222)

On the server, every `console.error` becomes a Sentry event (`captureConsoleIntegration` in `instrumentation.ts`), scrubbed like any other. Before this, Sentry kept these lines only as breadcrumbs and nobody was told. They are the failures that need a person: a card payment refused because the database failed (CON-192), a rate check that failed (CON-211, CON-205), the cron's money checks. So write `console.error` only for something someone must look at; use `console.warn` for the rest.

Checked by `lib/observability/console.test.ts`.

## Who is told

Alert rule "Send a notification for high priority issues" (Sentry, Alerts) e-mails the members of the `interya` organisation when a new high-priority issue appears. A new error is high priority. Check it still exists with `sentry alert issues list interya/interya`.

## Checked 2026-12-15

- `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT` set for Production and Preview, `SENTRY_AUTH_TOKEN` for Production (`vercel env ls production`, names only).
- `sentry event analytics --period 14d`: 3 events accepted, none dropped. The live checks INTERYA-1 and INTERYA-2 (2026-12-10) arrived scrubbed.

## What leaves the site

- **Off at the source:** user info, cookies, request bodies, query strings, local variables in stack frames, database query values, response headers. Request headers are limited to user-agent, accept-language and content-type.
- **`scrubEvent`** (`lib/observability/scrub.ts`) runs on every error. It replaces e-mails and phone numbers (Moroccan and international) in any text, the token in `/suivi/…` and `/payer/…` links, and any query string. It also drops cookie, authorization and IP headers.
- **`scrubSpan`** does the same for each trace span. Sentry 11 streams spans one by one and skips `beforeSendTransaction` for them, so spans go through `beforeSendSpan` instead.
- Stack frames are left as they are: they hold code, not client data. The source line shown around an error is our own code, so never write client data into the code itself, not even in a test.

### Checked live on 2026-12-10 (CON-105)

- A temporary route threw an error carrying an e-mail and a phone number that came in through the query string, with a session cookie on the request.
- In Sentry, the title read `order failed for [email] [phone]`, the cookie was gone and the user was empty.
- The stack trace was minified, because there was no auth token, so no source maps.
- The route was then removed, and the issues were resolved.
