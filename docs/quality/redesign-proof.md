# Proof that the redesign works (CON-376)

The owner asked for proof, not opinions, that the "Real, not template" work (Linear project P-CON-17: CON-372 headings, CON-373 template blocks, CON-374 colours, CON-375 real photos) makes the site better. Two proofs, decided before the redesign merges, so the answer can't be bent afterwards:

1. **A blind 5-second test:** people see the old and the new first screen without knowing which is which.
2. **Click-through numbers:** what real visitors do in the two weeks before the redesign goes live, and in the two weeks after.

The plain answer at the end is one of: **better**, **the same**, **worse**. It's written in "Results" below.

## 1. Blind 5-second test

**Pictures.** The first screen of home and catalogue, at 390×844 (phone) and 1440×900 (desktop), French, reduced motion so each picture is the page at rest:

```
node scripts/quality/proof-shots.mjs <base> <folder>
```

- **Before:** `docs/quality/proof/2026-12-21-before/`, taken from `main` at ba787765 (a production build, the local database). The same script also writes the whole page, which isn't kept in the repo: rebuild that commit and run it again to get them.
- **After:** the same command on the build that has CON-372, 373 and 374 merged, into `docs/quality/proof/<date>-after/`.

**People.** 10 to 15 people, of which at least 3 work in design (graphic, interior or web). Not the owner, the atelier's staff or anyone who has seen the site being built.

**How.**
- Each person sees 4 pictures (home and catalogue, old and new) for 5 seconds each, on the device the picture was taken for: phone pictures on a phone.
- The order is random per person, and nothing says which is old or new.
- After each picture, three questions:
  1. "Would you buy here?" (yes / maybe / no)
  2. "Do you think this site was made by AI or from a template?" (yes / not sure / no)
  3. "What does this shop sell?" (free text; it's right if it names mirrors, neon or wall decor)
- Tool: Lyssna's 5-second test (a few dollars a person), or a shared form with the pictures in it if the owner prefers.

**Owner's yes first.** Putting the pictures in an outside tool shares them. Nothing is uploaded until the owner says yes on CON-376.

**Reading it.** Count, for old and new separately: share of "yes" to question 1, share of "yes" to question 2, share right on question 3.
- **Better:** the new page gets more "would buy" and fewer "made by AI", and question 3 stays as good.
- **Worse:** the opposite on either of the first two.
- **The same:** anything in between, or a difference of one or two people out of 15, which is noise at this size.

## 2. Click-through numbers

**What is counted** (PostHog, production visits only, `env = 'production'`). A visit is one PostHog id: the site keeps it for one page load and the in-site page changes after it, with no cookie (`lib/analytics/send.ts`).

| Number | Meaning | From |
|---|---|---|
| catalogue → product | of visits that saw the catalogue, the share that opened a product | `$pageview` (page) |
| product → order now | of visits that saw a product, the share that tapped "Commander" or "Ajouter au panier" | `buy_now`, `add_to_cart`: sent to PostHog since CON-376 |
| WhatsApp taps | share of visits with a WhatsApp tap | `whatsapp_click` |
| left after one page | share of visits with a single page view | `$pageview` |

**How to get them.**

```
node scripts/quality/proof-numbers.mjs <from> <to> --print
```

That prints the query, to paste into PostHog's SQL editor: no key needs to leave PostHog. With the dashboard's read-only key (`POSTHOG_PERSONAL_KEY`, `POSTHOG_PROJECT_ID`) set, the script runs the query itself and prints the four numbers.

**Periods.** "Before" is the 14 days that end the day before the first redesign PR (CON-372 or CON-373) is live. "After" is the 14 days that start the day after the last of CON-372, 373 and 374 is live. Same query, same filters.

**Limits, said now so they don't surprise later.**
- `buy_now` and `add_to_cart` only reach PostHog once this change is live. If that's less than 14 days before the redesign, "product → order now" has a shorter "before" period; write its length next to the number.
- The site launches to the public with CON-324. If a period has fewer than 200 production visits, its numbers are written down but not used for the verdict: the blind test decides.
- Seasons, promotions and Instagram posts move these numbers too. Write down any promotion or campaign that ran in either period.
- One-page visits are slightly overcounted: a full page reload starts a new id. The bias is the same before and after.

## Results

Fill in once each part has run. Don't edit the protocol above after the "before" numbers are recorded: add a dated note here instead.

### Before (recorded on: not yet)

Pictures: `proof/2026-12-21-before/`. Counts on those pages, from `proof-shots.mjs` (neon lines and uppercase headings shown on the page, CON-372's baseline):

| Page | Neon lines (390 and 1440) | Headings | Uppercase headings |
|---|---|---|---|
| Home | 5 | 10 | 6 |
| Catalogue | 1 | 16 | 1 |
| Product | 4 | 8 | 4 |
| Atelier | 0 | 3 | 0 |
| Sur mesure | 0 | 12 | 0 |

Click-through numbers: not yet recorded. They need the PostHog read-only key, or the owner pasting the query (see above). Due before CON-372 or CON-373 merges.

- 2026-12-21: the owner saw the before/after of CON-372 (titles) and said yes. It is the first redesign change, so the "before" period is **2026-12-07 to 2026-12-20**. PostHog keeps past events, so these numbers can still be read after the merge: `node scripts/quality/proof-numbers.mjs 2026-12-07 2026-12-20 --print`.

### After

Not yet.

### Verdict

Not yet.
