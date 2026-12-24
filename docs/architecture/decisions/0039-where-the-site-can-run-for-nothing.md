# 0039. Where the site can run, and whether it can cost nothing

- Status: Proposed
- Date: 2026-12-24
- Decided by: waiting for the owner (it involves paying, or opening a hosting account)
- Linear: CON-444

## Context

The owner wants the client to pay nothing to run the site (2026-12-24). Supabase Free, Sentry Free and Resend Free fit today. Hosting does not: the site is on Vercel's free Hobby plan, whose [terms](https://vercel.com/legal/terms), section 4, say: "You shall only use the Services under a Hobby plan for your personal or non-commercial use." The shop is live at www.interya.ma, so it is outside those terms now.

This note asks one question: is there a free plan that **allows a shop** and **can run this site**? Nothing was deployed, no account was opened, and production, its domain and the live database were not touched.

## The answer

**No free plan we checked is safe to run the shop on.**

- **Cloudflare Workers Free allows a shop, but cannot run this one.** It gives each request 10 ms of processor time. A cached page usually fits (3 to 6 ms). The rest of the work does not: refreshing a cached page takes 26 to 95 ms, a quote PDF about 40 ms, and a signed-in admin page 41 ms or more.
- **Netlify Free allows a shop, and could fit on paper**, but only with about one release a week. Past 300 credits a month the whole site is replaced by "Site not available". At our recent pace of releases we would use about 21 times the allowance. The site was not built or run there.

## What the terms say

| Plan | A shop allowed? | The words |
|---|---|---|
| Vercel Hobby | **No** | "personal or non-commercial use" ([terms](https://vercel.com/legal/terms), section 4) |
| Vercel Pro | Yes | The paid plan, "for professional developers, freelancers, and businesses" ([Pro plan](https://vercel.com/docs/plans/pro-plan)) |
| Cloudflare Free and Paid | Yes, with two conditions | The [agreement](https://www.cloudflare.com/terms/) has no non-commercial clause. Section 2.2.1 forbids to "(h) process or collect personal or business credit card information on any web property that is receiving Free Services" and to "(a) […] sign up for the Services on behalf of a third party" |
| Netlify Free | Yes | The [agreement](https://www.netlify.com/legal/self-serve-subscription-agreement/) has no non-commercial clause; section 2.5 lets a customer "build, deploy, and host sites and applications for third parties" |

- **Cloudflare's card rule (h)** does not stop us today: the card number is typed on the bank's page (CMI, `lib/payments/cmi.ts`), never on ours. A card form on our own pages would break it. Both clauses are also in the version that starts on [15 January 2027](https://www.cloudflare.com/terms-update/).
- **Cloudflare's rule (a)** means the client opens the account, not us.
- **Netlify** may "suspend, disable, or remove any site or application on the Free Usage Tier at any time, with or without notice" (section 5.1).

This is our reading of the terms, not legal advice.

## What we measured on Cloudflare Workers

Built with OpenNext 1.21.2 and run on a laptop (Apple M2) in Cloudflare's own runtime, against the local Supabase. The configuration and the scripts are on the branch `alaerattale001/con-444-opennext-trial` (commit `8da98a84`), which is for reading only and must not be merged.

### Size (limit: 64 MiB, which is 65,536 KiB)

| Build | Size | Fits? | Start-up (limit: 1 s) |
|---|---|---|---|
| As the site is today | 68,066 KiB | **No** | not measured |
| Minified, with the PDF's files | 59,311 KiB | Yes, 9% spare | 0.49 s |
| Minified, without `inlineCss` | 21,861 KiB | Yes | 0.29 s |

`experimental.inlineCss` (`next.config.ts`) copies the admin's 570 KB of styles into the build once for each admin page, about 37 MB in all. Turning it off fixes the size but gives back the speed it bought: largest paint on phones went from 2.0–2.2 s to 1.7–1.9 s with it (`docs/perf/2026-12-20-con-352.md`).

### Processor time per request, in milliseconds (Workers Free: 10)

20 requests per path, from V8's profiler, waiting excluded. "Usual" is the median. The "today" columns are the minified build with `inlineCss`.

| Path | Today: usual | Today: worst | No `inlineCss`: usual | No `inlineCss`: worst | Under 10? |
|---|---|---|---|---|---|
| Home, cached | 4.7 | 23.6 | 3.0 | 29.0 | Usually |
| Catalogue, cached | 5.1 | 28.6 | 3.6 | 10.4 | Usually |
| Product, cached | 5.5 | 21.8 | 3.6 | 15.0 | Usually |
| Checkout, cached | 4.0 | 15.5 | 3.3 | 12.0 | Usually |
| Home, refreshed | – | – | 47.5 | 64.7 | **No** |
| Catalogue, refreshed | – | – | 95.0 | 120.7 | **No** |
| Product, refreshed | – | – | 54.2 | 65.0 | **No** |
| Checkout, refreshed | – | – | 26.4 | 50.6 | **No** |
| Admin sign-in page | 17.6 | 42.2 | 5.6 | 14.5 | Only without `inlineCss` |
| Admin help (no lists) | 42.6 | 75.4 | 41.2 | 55.3 | **No** |
| Admin Today | 219.1 | 370.5 | 212.4 | 418.7 | **No** |
| Quote PDF | 38.8 | 148.9 | 42.3 | 98.1 | **No** |

How far to trust these:

- **Admin Today is too high for a real day.** The local database is full of test rows (3,819 requests, 2,774 quotes). The help page shows the floor: it reads no lists and still takes 41 ms.
- **Cloudflare's processors were not measured.** That needs an account. Cloudflare tolerates an occasional overrun, but stops a Worker that is over "consistently" ([limits](https://developers.cloudflare.com/workers/platform/limits/)).
- **Production points the same way.** Vercel counted 1 h 10 of processor time for 32,700 function calls in 30 days: about 128 ms a call.
- **A shop page is refreshed on a visit once its copy is 5 to 60 minutes old.** If that work is cut off, prices and products stop updating.

### What works, and what breaks

| Part | In the Worker | To do |
|---|---|---|
| Next.js | OpenNext needs 16.5.2 or later; we have 16.4.6 | Upgrade. 16.5.3 built without a code change; our tests were not run on it |
| `proxy.ts` (admin gate) | Works: a signed-out visitor goes to the sign-in page | OpenNext still calls this support experimental |
| Cached pages, `revalidateTag` | Works: the next visit rebuilt the page, then it was cached again | Needs R2, D1 and a Durable Object. `updateTag` uses the same store; not tried on its own |
| `next/image` | Works, AVIF and WebP | Cloudflare Images: 5,000 different sizes a month free, we used 1,200. Past that, new sizes fail with error 9422 |
| Sentry (server) | Works: a thrown error reached a stand-in server | Two start-up warnings to look at; the release name comes from Vercel's variables |
| PDF (`@react-pdf/renderer`) | **Broken as is**; correct, with our fonts, after three fixes | Ship the fonts and the layout engine as files, and patch pdfkit's built-in fonts after each build |
| `web-push` | Works: encrypts and signs | Not sent to a real phone |
| `sharp` | **Broken**: Workers cannot load it | Replace it in 4 places: the AR mirror, uploaded photos, the gallery, review photos |
| `app/api/cron` | Its gate answers. The work itself was **not run**, because it changes the shared local data | Workers have no time limit while the caller waits, and our database waits 310 s |
| Limits on orders and forms | **Weaker**: they trust the first address in `x-forwarded-for`, which a visitor can write themselves on Cloudflare | Read `CF-Connecting-IP` instead (`lib/ai/limit.ts`, `lib/requests/submit.ts`) |
| Memory (limit: 128 MB) | **Open**: 129 MB in use at the end of the run, before clean-up of unused memory | Measure on a real account before any move |
| Domain | Not tried | The zone must be active on Cloudflare, so DNS leaves Vercel |

## What Netlify Free would use

An estimate from 30 days of Vercel usage; the site was not built there. [Rates](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/): 15 credits a production release, 20 per GB, 2 per 10,000 requests, 10 per GB-hour of functions. Allowance: 300.

| | Credits a month |
|---|---|
| 3.37 GB sent | 67 |
| 196,000 requests | 39 |
| Functions: at least 1.2 GB-hours; 9 if each call lasts 1 s at 1 GB (a guess) | 12 to 91 |
| **Before any release** | **118 to 197** |
| 411 releases, as in the last 30 days | 6,165 |
| 4 releases, one a week | 60 |
| **Total at one release a week** | **178 to 257** |

So 6 releases a month are safe at the high end, 12 at the low end. Part of today's traffic is our own testing, which would fall after the handover. The danger is the hard stop: a busy month closes the shop until the next one.

## Options

| Plan | Shop allowed | Monthly cost | What breaks | Work left |
|---|---|---|---|---|
| **Vercel Hobby** (today) | **No** | 0 | Nothing technical; Vercel may switch the site off | None |
| **Vercel Pro** | Yes | 20 USD, with 20 USD of usage included | Nothing | A plan change |
| **Cloudflare Workers Free** | Yes, no card form on our pages | 0 | Page refreshes, the admin and PDFs go over 10 ms | Not possible without rebuilding the site as mostly static |
| **Cloudflare Workers Paid** | Yes, same condition | 5 USD: our use is about 6 of the 30 million ms included | `sharp`, PDFs, order limits, until fixed; memory is open | Next upgrade, the fixes above, new release and secrets set-up, DNS move, full browser tests |
| **Netlify Free** | Yes | 0 | The whole site stops past 300 credits; the rest is untested | A trial like this one, a move, and a limit of about one release a week |

## Decision (proposed)

**Move the project to Vercel Pro, 20 USD a month.** It is the only option that is allowed, runs the site as it is, and needs no work. It also ends the breach of Vercel's terms today.

This does not meet the wish for 0. The choice left to the owner is who pays the 20 USD: the client, or the owner inside a maintenance price.

What would change this:

- **5 USD matters more than the work:** Cloudflare Workers Paid saves 15 USD a month (180 USD a year). First settle the memory question on a real account.
- **0 is a hard requirement:** Netlify Free is the only candidate left. Test it first, and accept that a busy month can close the shop.

## Consequences

- `docs/runbooks/launch.md` already plans Vercel Pro at 20 USD, so it stays correct.
- The site stays tied to Vercel for pictures, cache and releases.
- Whatever the host, no page of ours may take a card number while Cloudflare stays a possible next step.
- To undo it: the Pro plan is monthly and can be cancelled. The trial branch keeps everything needed to start a Cloudflare move.
