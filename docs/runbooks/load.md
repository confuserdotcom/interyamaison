# Load: what the site must hold, and how we check it

Plan: `../plans/2026-12-20-premium-fast-real.md`, project "Traffic and resilience". This file
starts with the load model (CON-382). The load tests (CON-383, CON-384) and the failure drills
(CON-385) write their results below it, against these numbers.

## 1. The load model (CON-382, 2026-12-21)

### The peak we plan for

**An assumption, for the owner to correct:** an Instagram or TikTok post goes viral, or a
campaign runs, and **1,000 visitors arrive within 10 minutes, with 50 browsing at the same
moment**. Almost all of them are on phones in Morocco, mostly mid-range Samsung Galaxy A.

What that means in requests, from how the site is built (a visit is about 5 pages, each page
about 20 photo requests and its React data):

| Over the 10 minutes | Count | Per second, on average |
| --- | --- | --- |
| Pages (HTML or React data) | about 5,000 | about 8 |
| Photos (`/_next/image`) | about 20,000 | about 33 |
| Orders (1% of visitors) | about 10 | — |
| Quote requests, call-back forms (2%) | about 20 | — |
| Advisor questions ("Un conseil") | about 50 | — |

**The test load is 2× this peak** (CON-383): 100 browsing at once, about 16 pages and 66 photos a
second.

### The target for each path at that peak

The times are p95 time to first byte, measured from a test machine in Europe. The error rate is
for answers other than the intended ones: a rate-limit refusal past its threshold counts as
**correct** (see below).

| Path | What serves it | p95 target | Errors allowed |
| --- | --- | --- | --- |
| Home `/fr` | Vercel cache (static) | 400 ms | 0% |
| Catalogue, a category | Vercel cache (ISR, `revalidate = 600`) | 400 ms | 0% |
| Product page | Vercel cache (ISR, `revalidate = 600`) | 400 ms | 0% |
| Photos, already cached (HIT) | Vercel image cache | 400 ms | 0% |
| Photos, first ask (MISS) | Vercel image optimizer | 1,000 ms (warmed beforehand, CON-379) | 0% (a 402 is a failure) |
| Cart `/fr/panier` | Vercel cache; the cart lives in the browser | 400 ms | 0% |
| Checkout page `/fr/commande` | function + catalogue from the data cache (`unstable_cache`, 600 s) | 1,000 ms | 0% |
| Place an order (`placeOrder`) | function + Supabase (rate check, insert) | 2,000 ms | 0% beyond rate refusals |
| Order page `/fr/commande/<ref>` | function, dynamic, Supabase read | 1,500 ms | 0% |
| Quote request, call-back form | function + Supabase | 2,000 ms | 0% beyond rate refusals |
| Advisor (`/api/assistant`) | function + Supabase rate check + Anthropic | first answer 4,000 ms | 0% beyond 429 refusals |

### What each path depends on, and the limits on our plans

Read on 2026-12-21. The site is on Vercel **Hobby** and Supabase **Free** today.
`launch.md` moves Vercel to Pro for launch.

| Provider | Limit | Hobby / Free | Pro | Source |
| --- | --- | --- | --- | --- |
| Vercel functions | concurrency | "Scales automatically based on demand" | same | [functions/limitations](https://vercel.com/docs/functions/limitations) |
| Vercel functions | invocations a month | 1,000,000 | usage-based ($0.60 a million) | [fair-use guidelines](https://vercel.com/docs/limits/fair-use-guidelines) |
| Vercel functions | Active CPU a month | 4 hours | usage-based | same |
| Vercel functions | provisioned memory a month | 360 GB-hours | usage-based | same |
| Vercel functions | max duration | 300 s | 300 s default, 800 s max | [functions/limitations](https://vercel.com/docs/functions/limitations) |
| Vercel CDN | Fast Data Transfer a month | 100 GB | flat-rate CDN | [fair-use guidelines](https://vercel.com/docs/limits/fair-use-guidelines) |
| Vercel image optimizer | transformations a month | 5,000; then new sizes answer **402** | $0.05–0.08 per 1,000 | [image limits](https://vercel.com/docs/image-optimization/limits-and-pricing), `../perf/2026-12-21-con-379.md` |
| Vercel, over a Hobby limit | — | "Vercel can pause a Hobby team that exceeds its included usage limits", for up to 30 days | — | [fair-use guidelines](https://vercel.com/docs/limits/fair-use-guidelines) |
| Supabase | direct connections, Nano compute | 60 | by compute size | [compute-and-disk](https://supabase.com/docs/guides/platform/compute-and-disk) |
| Supabase | pooler clients, Nano | 200 (pool size 15) | by compute size | same |
| Supabase | egress a month | 5 GB | see pricing | [pricing](https://supabase.com/pricing) |
| Supabase | database size | 500 MB | see pricing | same |
| Supabase Auth | sign-in, token | 30 and 150 per 5 min per IP | same | [auth rate limits](https://supabase.com/docs/guides/auth/rate-limits) |
| Supabase Free | pausing | "paused after 1 week of inactivity" | never | [pricing](https://supabase.com/pricing) |
| Anthropic | Start tier, Sonnet / Haiku | 1,000 to 4,000 requests a minute, 2,000,000 input tokens a minute; $500 a month spend cap | higher tiers | [rate limits](https://platform.claude.com/docs/en/api/rate-limits) |

Vercel's pages say nothing about load testing. The fair-use page forbids "circumventing or
otherwise misusing Vercel's limits". So CON-383 runs against a preview, at 2× this peak, for
minutes, not hours.

### Our own limits, which must refuse past their thresholds

These are correct behaviour, not failures. They live in the database (`take_rate_limit`), so
every server instance shares them.

Orders and leads count the browser first (an httpOnly cookie `iy_dev` with a random key, stored
only hashed), then the address, then the whole site (CON-394). Phones that share one mobile
address no longer hold each other back; a script that drops its cookie is held by the address.

| What | Per visitor (hashed IP) | Whole site | Where |
| --- | --- | --- | --- |
| Orders | 5 an hour per browser, 30 per address | 300 an hour | `20261231000051_forms_rate_per_device.sql` (CON-100, CON-211, CON-394) |
| Call-back and lead forms | 10 an hour per browser, 60 per address | 2,000 an hour | same |
| Quote requests | 5 an hour per browser, 30 per address | 500 an hour | `submit_request` (browser), `20261231000061_request_rate_per_device.sql` (address, site; CON-402) |
| Saved designs | 30 an hour | 2,000 an hour | `20261215000002_designs.sql` |
| Advisor | 40 an hour | 1,000 an hour | `app/api/assistant/route.ts` (CON-205) |
| Photo advice (`/api/vision`) | 15 an hour | 200 an hour | `app/api/vision/route.ts` |

### What this model says before any test

1. **Browsing should hold.** Pages and photos come from Vercel's cache. At 8 pages and 33 photos
   a second, no function and no database is touched, except on a cache refresh every 10 minutes.
2. **The first ask of a photo size is the weak point for speed.** It waits 300 to 400 ms more.
   On Hobby it is also the weak point for errors: past 5,000 transformations a month, new sizes
   fail. The warm-up (CON-379) handles the first; moving to Pro handles the second.
3. **Orders are few and the database is far from its limits.** 10 orders in 10 minutes is a few
   requests a minute through PostgREST, which pools its own connections. Supabase is not the
   bottleneck at this peak.
4. **A risk this model found, now fixed: the per-visitor limits counted only an IP address, and
   mobile networks commonly put many phones behind one address (carrier-grade NAT).** The sixth
   client on the same Maroc Telecom, Orange or inwi address in an hour would have been refused an
   order. CON-394 chose to count each browser (5 orders an hour) and to raise the address limit to
   30, keeping the site-wide 300. Raising only the address limit was rejected: one phone could then
   send 30 orders. `tests/db/shop_forms_rate.test.ts` proves six phones on one address each order
   five times and the sixth try of one phone is refused.
5. **The site-wide order cap (300 an hour) is above this peak** (about 60 an hour at its rate).
   A campaign ten times bigger would reach it; the owner should know the number.

### Who changes these numbers

The peak is the owner's to correct. The targets are the developer's, from what each path does.
After two weeks of real traffic, the field numbers (CON-377) replace the guesses about pages per
visit and photos per page.

## 2. In a spike or an outage (CON-385, 2026-12-21)

### What the visitor sees (drills, 390 px, French)

Run with `node scripts/e2e/drills.mjs <base> <drill> [screenshot dir]`. Each drill needs its own
server; the script's header gives the build command for each.

| Drill | Home, catalogue, product | Cart and checkout | Result |
| --- | --- | --- | --- |
| **The database does not answer** (`db-down`) | All three show, from the build's stand-in catalogue; no error page, no sideways scroll | The cart is kept; no order form; "Nous n'arrivons pas à vérifier les prix pour le moment. Votre commande est gardée", "Réessayer" and WhatsApp (CON-279) | pass |
| **The photo optimizer refuses** (`photos-down`, every `/_next/image` answers 402, as on Hobby past the month's allowance) | Every photo still shows: the browser asks once for the original file instead (`lib/picFallback.ts`). Home 17 of 17, catalogue 25 of 25, product 12 of 12 at 390. Heavier pages until the optimizer is back | not affected | fixed: CON-395 |
| **The AI provider fails** (`ai-down`, a wrong key) | not affected | not affected | pass after this change: a dead key or an account out of credit now answers like a site without a key: "Le conseiller n'est pas disponible pour le moment", WhatsApp, no box to type into (`lib/ai/offline.ts`). A busy provider (429, 5xx) still says "try again" |

Not drilled here: the order path under load (CON-384, needs an isolated database and the owner's
yes) and Vercel itself being down (nothing on our side can answer then).

### First 10 minutes / Les 10 premières minutes

**English.**

1. **What is broken?** Open the live site on a phone: home, catalogue, one product, the cart.
   Then the status pages: [vercel-status.com](https://www.vercel-status.com),
   [status.supabase.com](https://status.supabase.com),
   [status.anthropic.com](https://status.anthropic.com). Then Sentry (`sentry.md`) for the errors
   of the last hour.
2. **Database down (Supabase):** the shop still shows and the checkout keeps each client's cart
   and points to WhatsApp. Nothing to switch. Watch WhatsApp: orders arrive there. If the project
   was **paused** (Free plan, a week without activity), restore it from the Supabase dashboard.
3. **Photos slow and heavy (402 in the browser's network tab, or "Image Optimization" in Vercel's
   Usage page):** the month's transformations are used up. Photos still show: the site falls back to
   the original files, which are heavier and, for admin photos, count against Supabase egress.
   Moving the project to Pro ends it at once (`launch.md`).
4. **Advisor down:** nothing to do. It says it is unavailable and offers WhatsApp. Check the
   Anthropic key and credit when the rush is over.
5. **The whole site misbehaves, or a change must not be seen:** set `MAINTENANCE_MODE=1` in the
   Vercel project (Settings, Environment Variables, Production) and redeploy. Every public page then
   shows the maintenance page, with the e-mail address and the atelier's phone numbers, until the
   variable is removed and the site redeployed (`next.config.ts`). The admin, client links and
   card payment returns keep working.
6. **Pages look wrong or old only on phones that visited before, once the service worker is on**
   (ADR 0032; it is off until CON-419): remove `NEXT_PUBLIC_SW_ENABLED` in the Vercel project
   (Production) and redeploy. On their next visit, phones drop the worker and every file it kept.
   It never keeps a page or a price, so prices are never the cause.
7. Write what happened and when in the Linear issue for it, or open one.

**Français.**

1. **Qu'est-ce qui ne marche pas ?** Ouvrir le site sur un téléphone : accueil, catalogue, un
   produit, le panier. Puis les pages d'état :
   [vercel-status.com](https://www.vercel-status.com),
   [status.supabase.com](https://status.supabase.com),
   [status.anthropic.com](https://status.anthropic.com). Puis Sentry (`sentry.md`) pour les erreurs
   de la dernière heure.
2. **Base de données en panne (Supabase) :** la boutique s'affiche toujours, la commande garde le
   panier du client et propose WhatsApp. Rien à basculer. Surveiller WhatsApp : les commandes y
   arrivent. Si le projet a été **mis en pause** (plan gratuit, une semaine sans activité), le
   relancer depuis le tableau de bord Supabase.
3. **Photos lentes et lourdes (402 dans l'onglet réseau du navigateur, ou « Image Optimization »
   dans la page Usage de Vercel) :** les transformations du mois sont épuisées. Les photos
   s'affichent quand même : le site charge les fichiers d'origine, plus lourds et, pour les photos
   de l'admin, comptés dans le trafic Supabase. Passer le projet en Pro règle le problème tout de
   suite (`launch.md`).
4. **Conseiller en panne :** rien à faire. Il dit qu'il n'est pas disponible et propose WhatsApp.
   Vérifier la clé Anthropic et le crédit une fois le pic passé.
5. **Tout le site va mal, ou un changement ne doit pas être vu :** mettre `MAINTENANCE_MODE=1` dans
   le projet Vercel (Settings, Environment Variables, Production) et redéployer. Chaque page publique
   affiche alors la page de maintenance, avec l'adresse e-mail et les numéros de l'atelier,
   jusqu'à ce que la variable soit retirée et le site redéployé (`next.config.ts`). L'admin, les
   liens clients et les retours de paiement par carte continuent de fonctionner.
6. **Des pages s'affichent mal ou anciennes, seulement sur les téléphones déjà venus, une fois le
   service worker allumé** (ADR 0032 ; éteint jusqu'à CON-419) : retirer `NEXT_PUBLIC_SW_ENABLED`
   dans le projet Vercel (Production) et redéployer. À leur visite suivante, les téléphones
   oublient le worker et tous les fichiers qu'il gardait. Il ne garde jamais une page ni un prix :
   les prix n'en sont jamais la cause.
7. Noter ce qui s'est passé et quand dans l'issue Linear correspondante, ou en ouvrir une.
