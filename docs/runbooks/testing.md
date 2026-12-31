# Testing: every check, what it proves, how to read a failure

There are four levels. Run the lower ones first: they are faster, and when they fail the cause is easier to find.

| Level | Command | Proves | Time | Needs |
|---|---|---|---|---|
| 1. Full fast gate | `npm run check` | Lint, types, unit tests, the 3D room budget and the room manifest all pass | 1–2 min | nothing; the manifest check needs internet when the base is remote |
| 2. Database rules | `npm run test:db` | Row-level security and triggers behave: who can read and write what | 1 min | local database (`npm run db:start`) |
| 3. Browser, no database | `npm run e2e:<name>` (see below) | Pages work in a real Chrome at 1440×900 and 390×844 | 1–5 min each | a production build on port 3112 |
| 4. Browser, with database | `npm run e2e:<name>` (see below) | Whole admin and client journeys work end to end | 2–10 min each | build on port 3112 and the local database |

## Level 1: `npm run check`

It runs, in order:
- `npm run lint`: ESLint.
- `npm run typecheck`: `tsc --noEmit`.
- `npm run test`: Vitest unit tests, the `*.test.ts` files next to the code in `lib/` (and `components/motion/`). The database tests are separate, in `tests/db/`.
- `node scripts/rooms/budget.mjs`: every room set stays under its download budget (see `assets.md`).
- `node scripts/rooms/check-manifest.mjs`: every file `lib/roomFiles.json` names exists, is reachable and is the size it claims (see `assets.md`). With the base pointing at storage it makes 75 HEAD requests; with `/rooms/` it only checks the shape.
- `npm run eval:assistant -- --replay`: the assistant's eval on hand-written conversations, free (see `assistant-eval.md`). It checks the runner, the tools' inputs and the checkers, not the model.

Two kinds of unit test need a word:
- **Property tests** (`*.property.test.ts`) throw hundreds of generated inputs at the real functions with a fixed seed. On failure the message holds the seed and the input: paste the input into a plain test to replay it.
- **Pinned known bugs** (`it.fails("CON-99: ...")`) show as "expected fail". If one turns red with "Expect test to fail", the bug is fixed: switch `it.fails` to `it`. Details in `../quality/TESTING_STRATEGY.md`.
- **Admin kit controls** (`components/admin/ui/**/*.test.tsx`) render in jsdom and run UI SDK's `checkPattern(root, pattern)`. It checks the control against its WAI-ARIA pattern: roles, names, one tab stop, arrows, Home and End, Escape, and that focus never falls to the body. **Every new kit control ships with one.** The existing ones are in `kit.test.tsx`, `patterns.test.tsx` and `views/views.test.tsx`. jsdom lacks popovers and modal dialogs. `tests/dom-setup.ts` stubs them for UI SDK controls. Astryx controls built on native popovers need the browser-like stand-in in `patterns.test.tsx` (`nativePopovers()`). A menu moves focus into itself a frame after it opens: after opening one, `await focusInside(menu)` (`tests/focus.ts`) before `checkPattern`, or the check sees focus still on the trigger (CON-282).

Run one unit test file: `npx vitest run path/to/file.test.ts`. Re-run on save: `npx vitest path/to/file.test.ts`.

## A new worktree

Each task has its own worktree (`../site-<issue>`). Before its first build:

- Run `npm ci` in it. Never symlink `node_modules` from another worktree: Turbopack does not resolve packages outside the worktree, so `next build` fails ("Filesystem root used for resolution"), and every browser test then fails for a reason that hides the real one, because no server started (CON-58).
- If you made such a link by mistake, remove the link alone with `rm node_modules`. Never `rm -rf node_modules/`: with the slash it deletes through the link, into the other worktree.
- Give it a `.env.local` with the local Supabase keys, as `../admin-setup.md` step 2 says. They are public demo keys; never copy a real `.env.local` from another checkout.
- Nothing to do for the 3D rooms: a local `next dev` or `next build` serves them from `public/rooms/`, and first fetches the files that are missing (`scripts/rooms/base.mjs`, CON-442). If it prints that it could not, fix that before running browser tests: they would use the live storage. Each file version is fetched from storage once per machine and kept next to the shared `.git` folder; every later worktree copies it from there ("75 from this machine's copy"). Test runs that pulled the 125 MB of rooms from storage each time took the live project to five times its free egress (CON-259). CI does the same from its own cache; `studio.mjs` checks the rooms come from wherever the build was told.

## Levels 3 and 4: the browser tests

First, build and serve the site the way production does. Use a second terminal and leave it running:

```bash
npx next build && npx next start -p 3112
```

Then run any of these from the first terminal. Most run at both sizes, 1440×900 and 390×844, on their own.

**Waiting for the 3D view.** A studio test that takes a picture after a change waits with `await b.still()` (`scripts/e2e/browser.mjs`), not a fixed `sleep`. The view only draws when something changes, and it marks each frame it draws, so `still` waits until nothing has been drawn for half a second; `still({ set: true })` also waits for the room's furniture set. It is quick on a fast machine and patient on a loaded one. Where the picture never stops moving (an RGB neon, a mirror that was tapped and swings), keep a fixed wait and say why in a comment. When `still` gives up after 15 s it prints the line it was called from: that spot needs a look.

**No database needed** (CI runs the first six on every pull request, in three lanes side by side: `node scripts/e2e/lanes.mjs "<cmd>\n<cmd>" "<cmd>"` runs each lane's commands in order, the lanes at once, and prints each result in one block; anything that measures time, like `studio-perf`, runs alone after them):

| Command | Checks |
|---|---|
| `node scripts/e2e/seo.mjs http://localhost:3112` | Titles, descriptions, sitemap, language links, structured data, AI crawlers named in robots.txt |
| `node scripts/seo/live.mjs https://www.interya.ma` | The live site only (CON-445): search and AI crawlers get in, the old addresses lead to www, unknown pages answer 404. Weekly in `seo-live.yml` |
| `node scripts/e2e/pages.mjs http://localhost:3112 1440 900` | Every sitemap page loads with no error (also run at `390 844`) |
| `node scripts/e2e/studio-comeback.mjs http://localhost:3112 390 844` | The studio gives back the last design after browsing and coming back with nothing in the address; a link to a design wins; "Repartir de zéro" forgets it (CON-125) |
| `node scripts/e2e/phone-light.mjs http://localhost:3112 390 844` | What a phone gets in place of the mouse (CON-167): the card in the middle of the screen shows its other light, the price and the order button from the first screen, thumbnails under the product photo; runs in CI |
| `node scripts/e2e/comforts.mjs http://localhost:3112 390 844 fr` | What visitors asked for (CON-460): the wheel does not glide, back to the top, dark with the device, three links in the menu, filters that count and sort, drawings in the order, WhatsApp for a visit, and the wall drawn to scale without 3D; also at `1440 900`; both run in CI |
| `node scripts/e2e/openings.mjs http://localhost:3112 390 844 fr` | The opening of the catalogue and its categories (CON-368, CON-369, CON-425): the film's first frame is the main photo (the LCP), the video fades in after load, never under reduced motion or Save-Data, and pauses off screen; a category opened from its address shows the same film; picking categories one after the other keeps the same video playing, watched on every frame through the end of its loop: never restarted, paused, hidden, resized or downloaded again, while the title, description and language links follow; the old `?opening=` links show the same film; the title stays on top. Also at `1440 900 en`; both run in CI |
| `node scripts/e2e/hero-choice.mjs http://localhost:3112 390 844` | The home page's film picked in Réglages (CON-424): both films play in the admin, saving switches the home page in fr and en and back, a manager has no such tab. Needs `npm run db:seed-users`; also at `1440 900`; both run in CI |
| `npm run e2e:assistant-cost` | What the assistant costs, in Réglages (CON-341): today, the month, per person and day by day in dirhams and dollars, fr and en; a cap is saved, one that makes no sense is refused, a manager only reads, staff stay out. Writes its own calls in the local database and removes them; both sizes; runs in CI |
| `node scripts/e2e/next-slot.mjs http://localhost:3112 390 844` | The next free atelier slot (CON-388): set in Réglages boutique, shown under the lead time on a made-to-order product page and at checkout in fr and en; "Cette semaine", "Ne rien afficher", and a slot not updated for 14 days shown as hidden. Needs `npm run db:seed-users`; also at `1440 900`. `SHOTS_DIR=<folder>` keeps screenshots |
| `node scripts/e2e/slot-suggestion.mjs http://localhost:3112 390 844` | The suggested next free slot (CON-409): Réglages boutique says "Suggéré : semaine du …" from the board's "À lancer" and "En fabrication" orders, the week matches the rule worked out again from the database, nothing reaches the site before "Utiliser cette semaine", then the product page shows it; fr and en. Reads the board, writes no order; the shop settings are put back. Needs `npm run db:seed-users`; also at `1440 900`. `SHOTS_DIR=<folder>` keeps screenshots |
| `node scripts/e2e/favourites.mjs http://localhost:3112 390 844 fr` | Favourites and « Vus récemment » kept on the phone (CON-389): save, reload, list at today's price (never a price planted in storage), a piece no longer sold, remove, recently seen; 44 px hearts that work by keyboard. Also at `1440 900 en`; both run in CI |
| `node scripts/e2e/reply-promise.mjs http://localhost:3112 390 844 fr` | The WhatsApp reply promise under the order button (CON-390): with the browser clock set to moments in Oujda (open, the midday break, Thursday night before the closed Friday) the line says what `lib/shop/replyPromise.ts` promises, describes the WhatsApp link, comes from the server empty and shifts nothing; with no atelier clip filmed, no clips slot. Also at `1440 900 en`; pass a folder as 5th argument for screenshots |
| `npm run e2e:notfound` | A wrong address, or a dead tracking or payment link, shows an Interya page in the right language, never Next's black one |
| `node scripts/e2e/keyboard.mjs http://localhost:3112 390 844` | Everything can be reached and used with the keyboard |
| `node scripts/e2e/studio-link.mjs http://localhost:3112 390 844` | A studio link opens the same piece |
| `node scripts/e2e/frame-outline.mjs http://localhost:3112 390 844` | A frame with its own shape, and its extras (open on spacers, raised glass, double line): picked, kept in the link, taken away again (also at `1440 900`) |
| `node scripts/e2e/studio-perf.mjs http://localhost:3112 390 844` | The studio's field numbers: one `studio_perf` event per visit, nothing personal in it, and the studio still works without WebGL |
| `node scripts/e2e/screen-reader.mjs http://localhost:3112 390 844` | Names and roles a screen reader needs |
| `npm run e2e:shop` | Cart and checkout |
| `npm run e2e:early-tap` | Taps made before the page's scripts have arrived (CON-429, CON-431) are carried out once they have, exactly once: the buy box with the size and quantity picked meanwhile, the gallery, the hearts, the phone's menu and filters, the advisor, and the pro form (needs the local database). In CI |
| `npm run e2e:bfcache` | Back and Forward come from the browser's memory (bfcache) on the public pages, at 390 and 1440 (CON-380); fails only on a reason the page causes (an `unload` handler, `no-store`) |
| `npm run e2e:seo-copy` | What buyers and answer engines read (CON-283): category, product, create and photo pages have titles of 45–60 characters and descriptions of 120–155, the essentials text with the from price, questions that open by keyboard and match the FAQPage data, 44 px questions on phone, no sideways scroll |
| `npm run e2e:catalogue-down` | Cart and checkout when the catalogue cannot be read (CON-279): lines kept, no price, nothing marked gone, "try again" and WhatsApp. Needs its own build against a database that does not answer: `rm -rf .next` first (a cached catalogue hides the failure), then `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 NEXT_PUBLIC_SUPABASE_ANON_KEY=x npm run build` and `npx next start -p 3112` with the same two variables |
| `node scripts/e2e/drills.mjs <base> db-down\|photos-down\|ai-down [shots]` | Failure drills at 390 (CON-385, `load.md` section 2): what a visitor sees when the database, the photo optimizer (402) or the AI provider fails. Each needs its own build; the script's header gives the commands. `photos-down` fails until CON-395 |
| `npm run e2e:price` | The price shown equals the price the server charges |
| `npm run e2e:service-worker` | The public service worker (ADR 0032, CON-381), at 390 and 1440: a second visit draws code and photos from it and never a page or page data; after the admin raises a price, a returning visitor sees it on the product, catalogue, cart and checkout, and the order is stored at it; after the admin signs out, its caches hold only code and photos. Needs the local database and a build with the worker on: `NEXT_PUBLIC_SW_ENABLED=1 npx next build`. The off switch, as one visitor across a build with it on and one without, and the `router-cache` check (fails until CON-418) are in the script's header |
| `node scripts/e2e/option-rules.mjs http://localhost:3112 390 844` | Options that do not go together (ADR 0014): the buy box keeps the choice picked, moves the clashing one, says why in fr and en; price, cart and 3D link follow (also at `1440 900`) |
| `npm run e2e:studio` | The 3D studio (needs ffmpeg) |
| `npm run e2e:prefetch` | Prefetch fits the connection (CON-378): under Save-Data, 3g or a weak 4G no link prefetches for being on screen; a touch, hover or keyboard focus prefetches that one page and the tap opens it; a good connection and a browser without `navigator.connection` (iPhone) prefetch as before. Runs in CI |
| `npm run e2e:top` | A link opens the next page at its top, Back returns to where you were, catalogue filters keep their place (CON-289) |
| `npm run e2e:glow` | A back-lit mirror's light on the wall fades out with no visible edge (needs ffmpeg, CON-288) |
| `npm run e2e:buying` | Typing a quantity, taking a line out and undoing it, own dimensions into the 3D studio, payment at the showroom for Oujda only, the two sides of the contact page (CON-290 to CON-295) |
| `npm run e2e:receipts` | After ordering: the order's link, steps to pay, a receipt refused then confirmed, finding the order again, delivery of large pieces (CON-297 to CON-299, needs the database) |
| `npm run e2e:export` | Saving a studio picture |
| `npm run e2e:wall`, `e2e:wall-size`, `e2e:lights` | Wall fill, wall sizes, lights in the rooms |
| `npm run e2e:enter-request` | A request written down for a client who phones or walks in (CON-313): from the Inbox's "Nouvelle demande", empty fields refused, a new card, the request opened with its channel and sizes, the same number on the same card (needs the database) |
| `npm run e2e:custom` | Made-to-measure request from the studio |
| `npm run e2e:motion` | Animations respect "reduce motion" |
| `npm run e2e:wall-pieces` | The wall composer (CON-167): the television sets the width of the wood, niches and drawers are dragged, resized, typed and moved by keyboard, never over the screen, and the bill adds up |
| `npm run e2e:wood-wall` | The home page's ordering (CON-448): the headline fits, the wood wall lights up on arrival, its switch works by mouse and keyboard, every choice changes the drawing and the message, a wider wall is drawn wider, the 11 pieces are drawn whole, a drawer opens by a tap, a key and « Tout ouvrir », what cannot be made is greyed with its reason (CON-451), no request without a name and a phone; a mirror added from the page, the entrance around it offered there and on the order page, a link that opens the wall with its mirror, the neon word whole; nothing widens the page; the wall is lit without scripts. Sends no request. `SHOTS_DIR=<folder>` keeps pictures. In CI |
| `npm run e2e:looks` | The ambiance pictures (CON-450): one wood recolours the entrance and the TV wall and goes on to the wall the visitor draws; every frame on every mirror and every light show their own picture; the 3D links carry the choice; the page says they are ambiance pictures. `SHOTS_DIR=<folder>` keeps pictures. Also nine pieces and nine styles, each opening the wall on it, before and after under one handle by press and by keyboard, and five buttons into the 3D studio with no 3D loaded on the home page (CON-452). In CI |
| `npm run e2e:door` | The home page's way into the 3D studio (CON-454): scrolling the whole page starts no 3D; a film of the room plays on screen and rests off screen; a tap grows it to the whole screen and the live studio takes its place, with its real furniture even on a line the browser calls 3G (phone size); the close button and Back return where the visitor was; a second visit keeps the studio. Also: the other language is one tap away in the header. Sends nothing, so it runs on the live site too. |
| `npm run e2e:ambiance` | Ambiance pictures on product pages (CON-453): a proposed one is not on the product until « Publier », then comes last in the gallery, captioned « Images d'ambiance », in fr and en. Local database. In CI |
| `npm run e2e:hero-film` | The home hero's film (CON-412): each screen gets the cut of its shape, wide or upright; the still is its first frame and the only picture downloaded; one film, after load, playing, waiting while the page covers it, paused by its 44 px button; every word over it readable at every second of the film; no film under reduced motion or Save-Data. `SHOTS_DIR=<folder>` keeps a picture per second. In CI |
| `npm run e2e:early-photo` | The next page's photo starts downloading on touch, an 80 ms mouse rest or keyboard focus (CON-366): one preload per card, none twice, none under Save-Data or on 2G (with Next's prefetch blocked); then, with it on, the product page shows the photo fetched ahead and no photo downloads twice. In CI |
| `npm run e2e:slow-arrival` | A tap before the catalogue could be prefetched, on a 1.2 s line (CON-398, ADR 0033): the page stays, a hairline shows after 150 ms, then the catalogue arrives whole, never a blank page or loading shapes. In CI |
| `npm run e2e:fade` | The page cross-fade (CON-274): one transition from "Buy now" to the checkout, and a real press during the fade ends it and reaches the field under it. Plays animations 10 times slower so the press lands inside the fade |
| `npm run e2e:budget` | Draw calls and triangles of every room at every quality step. CI runs it on a pull request that changes what the studio draws: `git diff --name-only origin/main | node scripts/e2e/studio-touched.mjs` says whether yours does |
| `npm run e2e:hand` | The hand on the 3D view (CON-421): a drag looks around wherever it starts, a tap picks a piece up and only then does a drag move it, two fingers always zoom, "Done" and Escape put it down; the right-click menu with mouse and keyboard. Real touches at 390. In CI |
| `npm run e2e:several` | Several pieces on one wall in the studio: add, pick, keyboard, no overlap, undo, cart lines (CON-32) |
| `npm run e2e:people`, `e2e:facts`, `e2e:reviews` | Other public pages and facts |

**Database needed** (run `npm run db:start` and `npm run db:reset` first; each script reseeds the logins itself). CI job "database e2e" (three parts that run side by side, each with its own database: "shop", "quotes" and "studio-admin"; keep them close in length, the list per part is in `.github/workflows/ci.yml`) runs `npm run test:db`, `e2e:shop`, `e2e:price`, `e2e:quotes`, `e2e:bridge`, `e2e:design`, `e2e:design-order`, `e2e:design-quote`, `e2e:promo`, `e2e:rowclick` and `e2e:dashboard` on every pull request against a local Supabase it starts itself; the others are still by hand:

| Command | Checks |
|---|---|
| `npm run e2e:admin` | Login with authenticator, the admin at both sizes |
| `npm run e2e:price-change` | A price raised while a client has the shop open (CON-418, CON-420): the cart and the checkout, reached without reloading, show the new price; a checkout left open shows it on coming back to the tab and keeps what was typed; one raised while the client looks at the checkout holds the order, shows the new total, and is stored only once confirmed. Puts the prices back through the product editor and removes its own order. Both sizes |
| `npm run e2e:assistant-api` | The admin assistant's address (CON-334) with a stand-in for Claude, no paid call: signed out is refused, a question runs a tool as the person, the conversation goes on with the same beginning, a command that writes is not run, nor anything a hostile text asks for, a page of another site and a huge message are refused, four messages at once are all on the bill, a refusal, a cut answer and a busy provider each say so in fr and en, a busy provider costs nothing and a stopped answer is settled under its full hold (CON-432), a question over the budget is refused and leaves no empty conversation (CON-434), someone else's conversation is not found. Needs `node scripts/e2e/claude-fake.mjs 3197` and the app on port 3113 with `ANTHROPIC_BASE_URL=http://127.0.0.1:3197 ANTHROPIC_API_KEY=sk-e2e ASSISTANT_OPEN_TO=team` |
| `npm run e2e:assistant-panel` | The assistant's panel (CON-335), at 1440×900 and 390×844, in fr and en, with the same stand-in and the same app on port 3113: button and Cmd/Ctrl+J, chips that call no model, rows and a record as cards, a change refused with the page to go to, stop, retry, a slow, cut or busy answer, offline, the day's budget, photos made 1280 px in the browser, past conversations. `SHOTS=<folder>` keeps a picture of each state |
| `npm run e2e:promotions-admin` | Promotions admin (CON-80): plan a sale, live preview, warning from 30 %, refused above the owner's cap, saved under "À venir" in Oujda's time, stopped after a confirm, both in the history. Removes the rows it made |
| `npm run e2e:promo` | Promotions on the site: struck price, badge, banner, the product's schema.org `Offer` (same price, `priceValidUntil` the end day; CON-284), cart, checkout, stored order and WhatsApp message, then list prices once they end. The server needs `SUPABASE_SERVICE_ROLE_KEY` (local) or the order is not stored. Run `node scripts/e2e/promotions.mjs seed` **before** `npm run build` (the cached pages must carry the test promotions); it switches off any other promotion in the local database. `node scripts/e2e/promotions.mjs off` switches the two test ones off |
| `npm run e2e:requests` | Public forms to the admin inbox and replies |
| `npm run e2e:inbox-view` | The Inbox as a view: filter, group, counts, old links |
| `npm run e2e:quotes` | Request to quote to order, deposit, versions |
| `npm run e2e:bridge` | A web order becomes an atelier order: same client, lines, total, deposit; money taken online is flagged; converting again (a second tab) opens the same atelier order |
| `npm run e2e:design-order` | A wall ordered from the studio opens in the admin as the client made it, from the web order and from the atelier order; an older order still opens its piece |
| `npm run e2e:design-quote` | A price asked for a wall made in the studio: the request shows it as it was sent, lists the design's versions, and a quote starts with one line per piece |
| `npm run e2e:design` | "Save and share" in the studio: the private link opens, in a new browser, the same address, summary and price; a change offers "Save again"; an unknown link is a 404 |
| `npm run e2e:paylinks` | Quote PDF and card payment links (use the test CMI values in `../admin-setup.md`) |
| `npm run e2e:clientlink` | The client's follow-up page. Build with `NEXT_PUBLIC_SITE_URL=http://localhost:3112`: the link takes its address from the build, and without it the link opens the live site (the script then stops and says so) |
| `npm run e2e:production` | Workshop steps and the production board |
| `npm run e2e:artisan` | The artisan's pages (CON-435): Production, Livraisons, Agenda and Stock list the real work, show no amount anywhere, and no link on them leads to a page that refuses the artisan. Makes its own people and orders; fr at 1440, en at 390; runs in CI |
| `npm run e2e:production-view` | The workshop list as a view (CON-173): filter, group, reload, old `?col=` links, moving one on from the list |
| `npm run e2e:deliveries` | Trips, signature, delivery note |
| `npm run e2e:deliveries-view` | The deliveries list as a view (CON-173): filter, group, cash per section, reload, old `?qui=` links, "En route" from the list |
| `npm run e2e:visits` | Measure visits and the calendar |
| `npm run e2e:stock` | Suppliers, materials, reservations |
| `npm run e2e:stock-view`, `e2e:suppliers-view` | The Stock and Suppliers lists as views: filter, group, counts, old links |
| `npm run e2e:invoices` | Invoices |
| `npm run e2e:invoices-view` | The Invoices list (CON-174): what each invoice still owes by the payments ledger, filters, groups, totals per section, reload, old links, and what the accountant sees; desk in French, phone in English |
| `npm run e2e:quotes-view` | The Quotes list (CON-174): one section per state with its count and total, filters, sort, reload, a client's own quotes, old links; desk in French, phone in English |
| `npm run e2e:pro` | Professional clients |
| `npm run e2e:aftersales` | After-sales cases |
| `npm run e2e:notification-sound` | A phone alert that arrives while the admin is open plays the soft "notification" sound once (a real push delivered to the service worker through DevTools); a page opened later stays silent; "Sons : Coupés" silences it (CON-350) |
| `npm run e2e:nav-prefs` | Each person's sidebar (CON-91): hide, reorder, kept after a reload, "Rétablir" |
| `npm run e2e:record-layout` | The record page of the admin kit (CON-182) at `/admin/preview/record`, both sizes, fr and en: Tab order, the facts rail staying in view, save and undo, a click right after an undo, refusal, offline. Start the server with `ADMIN_PREVIEW=1`, or the page is a 404 |
| `npm run e2e:rowclick` | Admin tables (CON-132): clicking a plain cell of a row opens the record; the tick box keeps its own click. Both sizes. Signs in as the dev root twice, and leaves 30 s between the two runs so the second two-step code is a fresh window |
| `npm run e2e:today` | What to do today (CON-340): a late order says its next step and the day promised, the oldest first, and opens the order; an unpaid invoice with what is left opens the payments; a group over twelve rows folds and opens in place; staff see no invoice, an artisan no order and no money; no model call. fr at 1440, en at 390; runs in CI |
| `npm run e2e:dashboard` | The manager's dashboard (Phase 8a, CON-187): opened from Today, six figures, four tabs, a day of its own typed in, each figure's list, the CSV of each tab, empty days in words, and staff kept out. Both sizes. In CI since CON-256 |
| `npm run e2e:code-reset` | A lost phone (CON-312): with a throwaway accountant of its own (never a shared test login), the owner sees «Réinitialiser le code» for them and not for themself, confirms, sees «Code à créer» and the message; the code is gone and the history says who removed it; the person signs in, is asked for a new code, sets it up and gets in; the login is removed at the end. Both sizes |
| `npm run e2e:first-run` | A main admin page with nothing in it yet (CON-314): it asks the local database which pages are empty; each empty one says what it is for, offers one main button and "Comment faire", which opens the article in the help panel; a page with rows shows its list instead; the artisan reads Production and Materials without a button. Both sizes. In CI first, while the database is nearly empty |
| `npm run e2e:lighthouse-admin` | Lighthouse 12 accessibility on Réglages, Journal, Notifications (signed in as the dev root) and the sign-in page, at 1440×900 and 390×844 (CON-161). Fails under 95 and lists what Lighthouse flagged. Lighthouse comes through `npx`, not a dependency. `PAGES=orders,clients` measures other admin pages |
| `npm run e2e:admin-lang` | Admin language (CON-97): staff picks English, `<html lang>` and the frame follow, saved in the database and the cookie, English on the first byte after a reload, a second device adopts it, back to French |
| `npm run e2e:overflow`, `e2e:overflow-en` | Nothing spills out (CON-136): every admin page, in French or English, at 1440×900, at 125, 150 and 200 % browser zoom (1152×720, 960×600, 720×450) and at 390×844. Fails when a line of text, a pill or a button reaches past the card, row or button drawn around it, or when the page scrolls sideways. Loads demo data like the audit. A box that is allowed to overflow takes `data-overflow-ok` |

What each admin test walks through is described in `../admin-setup.md`, under "Tests".

**A slow page, on a fast machine.** A test that reads a page before it has drawn passes here and fails on a slow CI runner. `E2E_SLOW=/admin/dashboard E2E_LATENCY=4000 node scripts/e2e/dashboard.mjs …` holds every request whose address contains that path (the page and its React data) for 4 s, so such a read fails on your machine first. Any test that opens Chrome through `scripts/e2e/browser.mjs` takes the two settings (CON-256).

**More than one session testing at once.** Every session shares the one local database. `node scripts/db/dev-root.mjs` keeps the dev root's password and two-step factor while they still work (the factor's secret is in a file every worktree shares, next to `.git`), so running it does not sign out another session testing as that root (CON-243; it used to, CON-123). For a root that is yours alone, named after your issue, use the same name for every command:

```
DEV_ROOT=con-123 node scripts/db/dev-root.mjs
DEV_ROOT=con-123 node scripts/e2e/admin-nav.mjs http://localhost:3112 1440 900
DEV_ROOT=con-123 npm run e2e:prices
```

That makes `root-con-123@interya.local` (secret in `scripts/db/.dev-root-con-123.json`, gitignored). Without `DEV_ROOT`, the shared `root@interya.local` is used as before.

**Admin walk-through audit** (local only; it loads demo data into the local database):

```
npm run db:seed-users
npm run audit:admin -- http://localhost:3114 1440 900 audit/1440
npm run audit:admin -- http://localhost:3114 390 844 audit/390
```

It signs in as the seeded owner, opens every admin page at one size, and writes a screenshot and a
metrics line per page. The redesign spec uses it for before and after.

**After any build:** `npm run check:secrets` fails if a server key could reach the browser.

## Which tests to run for a change

| You touched | Run at least |
|---|---|
| Anything | `npm run check` |
| A page or a component | `pages`, `keyboard`, `screen-reader` at both sizes |
| Prices, cart, checkout | `e2e:shop`, `e2e:price` |
| Web orders in the admin, or the atelier order | `e2e:bridge`, `npm run test:db` |
| Saving or opening a design (`/[lang]/design/[token]`) | `e2e:design`, `npm run test:db` |
| The 3D studio | `e2e:studio`, `studio-link`, `frame-outline`, `studio-perf`, `e2e:export` |
| A room set | `node scripts/rooms/budget.mjs`, `e2e:studio` |
| A migration or RLS | `npm run test:db`, then the e2e for that admin area |
| An admin area | its `e2e:<area>` |
| The admin kit (`components/admin/ui/`) or `app/admin/astryx.css` | `e2e:admin`, `audit:admin`, `e2e:overflow`, `e2e:shop` (proves the admin styles did not reach the public site) |
| Admin layout or CSS (`app/admin/shared.css`, a list row, a card) | `e2e:overflow` and `e2e:overflow-en` |

## Reading a failure

- **Lint or types:** the message gives the file and line. Fix it there.
- **Vitest:** it prints "expected … received …" and the test's name. Read the test first: it says what should happen.
- **e2e:** the script prints the step that failed and the page address. Most also save screenshots into `shots/` (not in git). Open the page yourself at that size to see it.
- **"connect ECONNREFUSED 127.0.0.1:3112":** the build is not running. Start it (see above).
- **"Chrome not found":** the tests look in the usual places on a Mac, Windows and Linux. Elsewhere, set `CHROME=/path/to/chrome`.
- **Database tests fail on login or "rate limit":** run `npm run db:seed-users`, which also clears the shared rate limit.
- **Budget fails:** a room set got too heavy. See `assets.md`.

More known failures: `troubleshooting.md`.

## Writing an e2e script

Every script that uses `checker()` from `scripts/e2e/browser.mjs` must end with:

```js
process.exit(done() ? 1 : 0);
```

A bare `done();` prints "N FAILED" but exits 0, so CI stays green on a failure. An open websocket or timer can also keep the script running after its last check. `lib/e2e/exitRule.test.ts` runs inside `npm run check` and fails if any script forgets this (CON-59).

## How a page arrives (the arrival film)

`scripts/perf/arrival.mjs` clicks into a page the way a visitor does, films it, and prints when each part became final: the fade, the main photo, the first row of product photos, the title and its label, layout shift, and the number of visual steps. The routes are atelier → catalogue, home → a category, and a card → its product. Each runs at 1440 and 390, as is and with a 4× slower CPU on 4G. Frames and a contact sheet (needs ffmpeg) go to `scripts/perf/out/arrival/`.

```sh
node scripts/perf/arrival.mjs                                        # against a build on :3112
node scripts/perf/arrival.mjs --base https://interyamaison.vercel.app  # the live site
node scripts/perf/arrival.mjs --sizes 390x844 --modes slow --routes catalogue
node scripts/perf/arrival.mjs --routes far --intent touch            # the last card, a touch held 90 ms first (hover: a mouse resting 250 ms)
```

`--intent` replays what comes before a visitor's click, so the early photo fetch (CON-366) has its head start; times then count from the touch or hover. The `far` route clicks the last card right after scrolling to it, before Next has prefetched its page.

Compare against the baseline in `docs/perf/2026-12-21-arrival-baseline.md`. The times are for before/after comparisons: headless Chrome paints on the CPU, so a real phone is the acceptance check (CON-363).
