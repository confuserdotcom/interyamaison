# Premium, fast, real: the plan behind six projects (2026-12-20)

The owner said the catalogue still doesn't feel smooth, especially its background photo, and asked for four things:
- a premium opening that says "catalogue";
- a site that no designer would take for AI-made;
- proof of each claim;
- reasons for visitors to stay;
- the fastest site a mid-range Galaxy A allows.

This plan answers that. It was reviewed (/plan-eng-review), then challenged by a second model (ChatGPT, pasted by the owner), and each of that model's points was checked against `main`. Every step is a Linear issue; each issue says why, what done looks like and how to check it.

## The six projects (initiative "Interya platform")

| Project | Priority | Why it exists | Issues |
|---|---|---|---|
| Smooth arrivals (P-CON-13) | Urgent | Opening the catalogue takes 5 visible steps over 1.1 s; the photo arrives after the click | CON-363 arrival film, CON-364 spike: fade waits for the photo, CON-365 colour placeholders, CON-366 photo on touch or hover, CON-367 one entrance, CON-391 this file |
| Catalogue opening (P-CON-14) | High | The owner's idea: a cylinder of mirrors, premium | CON-368 rendered film loop, CON-369 two openings and the owner picks on a phone, CON-370 shorter phone opening |
| Real, not template (P-CON-17) | High | Template tells: invented reviews, a gold line under every heading, marquee band | CON-371 no invented reviews, CON-372 headings and the neon line once per page, CON-373 template blocks out, CON-374 colours from the materials, CON-375 photo shoot brief, CON-376 proof, CON-119 |
| Speed floor (P-CON-18) | High | As fast as a Galaxy A allows, proven with field numbers | CON-377 field baseline, CON-10 CI gate, CON-378 prefetch fits the connection, CON-379 photos never wait for resizing, CON-380 lighter pages, CON-381 service worker (never prices) |
| Traffic and resilience (P-CON-15) | Medium | Hold a viral spike; never lose an order or a file | CON-382 load model, CON-383 browse load test, CON-384 order path load test, CON-385 failure drills, CON-392 backup also restores the files, CON-393 an order sent twice is stored once |
| Reasons to stay (P-CON-16) | Medium | Visitors come back and order | CON-386 AR on the wall, CON-387 real reviews, CON-388 next free atelier slot, CON-389 favourites, CON-390 reply promise and atelier clips |

## Order and dependencies

```
CON-363 arrival film ──► 364 spike ──► 366 photo on touch
        │                 365 placeholders, 367 one entrance, 369 openings, 378 prefetch
CON-368 film loop ──► 369 two openings (owner picks on a phone)
CON-377 field baseline ──► CON-10 CI gate
378, 379, 380 ──► 381 service worker (last in Speed floor)
CON-382 load model ──► 383, 384, 385;  CON-393 ──► 384
CON-371 no invented reviews ──► 387 real reviews
CON-376 proof ──► 372, 373, 374 (before/after first)
```

Real, not template, and Traffic and resilience don't wait on the others.

## Facts the plan rests on (measured 2026-12-20, live site)

- **Atelier to catalogue, filmed at 1440:** an empty gradient from 0.24 to 0.46 s, the photo snaps in at 0.64 s, cards appear from 0.7 to 1.1 s. At 390 with a 4× slower CPU, the photo arrives at about 0.44 s.
- **Lighthouse mobile LCP:** 1.78 to 1.92 s, measured. The other numbers on the speed slider page are modelled.
- **Two corrections to the first brainstorm:**
  - Critical-path JS on the catalogue is 164 KB gzip, not 550 KB (`docs/perf/2026-12-20-con-352.md`); the rest loads after the page.
  - Sentry already loads after the page (`instrumentation-client.ts`).

## The owner's four decisions (2026-12-20)

1. **Catalogue opening:** build both (the mirror-cylinder film and the product wall), then pick on a phone.
2. **Service worker:** yes, ADR first. It keeps code files and hashed product photos only, never pages or data that show a price.
3. **The neon line under headings:** once per page, as a signature.
4. **Footer marquee and the "2 ans / 2 h / 7 jours" row:** removed, after a before/after is shown.

## What the second review changed (each point checked against main)

- **Already true on main:**
  - The server re-prices every order (`placeOrder`, `priceFor`).
  - Admin price changes refresh the shop's cache.
  - The nightly backup restores the database and checks every table (ADR 0023).
- **Added:**
  - The 150 ms cap on the fade is our own `img.decode()` race; React does not provide it (CON-364).
  - The preload is built from the same `srcSet` and `sizes` as the page, so nothing downloads twice (CON-366).
  - The film's still picture is a full opening when autoplay is refused (CON-368).
  - An explicit allow list for the service worker, plus a test that changes a price while the page is open (CON-381).
  - Load tests use an isolated test database, never the client demo's (CON-383, CON-384).
  - Real-device checks on a Galaxy A and an iPhone (CON-363).
  - Lab, CI and field speed numbers are kept apart (CON-377).
- **New:**
  - CON-392: the backup also restores and checks the Storage files.
  - CON-393: an order sent twice is stored once.

## Not in scope

- A live WebGL opening: it stutters on Galaxy A GPUs.
- Accounts for favourites.
- Any change to prices or pricing rules.
