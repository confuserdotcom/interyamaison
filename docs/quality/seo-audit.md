# SEO and AI-answers audit (CON-126)

The audit of the live domain, with search numbers for Morocco, is in [seo-audit-2026-12-24.md](seo-audit-2026-12-24.md) (CON-445).

First pass: 2026-12-17, on a production build of `main` (a676329), every address in `sitemap.xml` (92 pages, fr and en). Re-run it with:

```sh
NEXT_PUBLIC_SITE_URL=http://localhost:3112 npm run build && npx next start -p 3112
node scripts/e2e/seo.mjs http://localhost:3112      # the gate: canonical, hreflang, share picture, noindex
node scripts/seo/audit.mjs http://localhost:3112    # this audit's crawl: lengths, h1, structured data, text, duplicates
```

Each finding names the issue or PR that fixes it. Search Console and Bing Webmaster wait on the real domain (CON-116).

## What is already right

- Every sitemap page answers 200, names itself as canonical, links its other language and `x-default`, has a title, a description and a share picture with alt text, and is not `noindex` (`scripts/e2e/seo.mjs`, all good).
- Exactly one `h1` on every page. No two pages share a title or a description. No image lacks an `alt`.
- Structured data: `HomeGoodsStore` on every page (address, geo, hours, phones, social links), `Product` with an `Offer` per size and `BreadcrumbList` on product pages, `ItemList` and `BreadcrumbList` on catalogue pages, and `FAQPage` on the FAQ.
- `robots.txt` lets every crawler in (AI search crawlers included) on the real domain only, and keeps preview builds and the `vercel.app` address out (`lib/seo.ts`, `shouldIndex`).
- Facts (name, address, phones, hours) come from one source (`lib/business.ts` through `getBusiness`), so they are the same on every page.

## Findings

| # | Finding | Why it matters | Fix |
|---|---|---|---|
| 1 | `/llms.txt` answered 404 | AI answer engines look for it to describe a site and pick the right page | This PR: generated from the same facts, catalogue, `priceFor` prices and delivery zones as the site (`app/llms.txt/route.ts`, `lib/llms.ts`) |
| 2 | The six category pages are the weakest pages on the site: titles of 20 to 29 characters ("Miroirs — Interya, Oujda"), descriptions of 29 to 49 characters, 90 to 146 words of text | They are the pages that should answer "miroir sur mesure Oujda", "néon LED Maroc", "tasseaux bois mural": today they have almost nothing for a search engine to match | Fixed in CON-283: `lib/seoCopy.ts`, checked by `npm run e2e:seo-copy` |
| 3 | Product pages: 13 descriptions under 70 characters, and titles that lead with the collection name ("Bab — Tableau / Interya") and leave out the city and what the buyer types | The title is the blue link people read; "Tableau Bab, peint à la main — Oujda" earns more clicks than "Bab — Tableau" | Fixed in CON-283: `lib/seoCopy.ts`, checked by `npm run e2e:seo-copy` |
| 4 | `/creer`, `/photo` and `/conseil` have 35 to 112 words of text and short titles | Thin pages rank poorly. `/conseil` is a tool, so it can stay as it is; `/creer` and `/photo` answer real questions ("faire un néon avec mon logo") and deserve a paragraph and a few questions | Fixed in CON-283: `lib/seoCopy.ts`, checked by `npm run e2e:seo-copy` |
| 5 | The sitemap lists `SEED_PRODUCTS`, the built-in test catalogue, not the live one | Once the real catalogue is in (CON-167), a product sold only in the database never reaches the sitemap, and a test product that is no longer sold stays in it | Fixed in CON-284: the live catalogue, and `productOffers` prices with `priceFor` |
| 6 | The `Offer` price on a product page is the list price (`v.price`). The page shows the promotion price while one runs | Google flags a price that differs from the page ("price mismatch"), and the rich result shows the wrong price | Fixed in CON-284: the live catalogue, and `productOffers` prices with `priceFor` |
| 7 | Core Web Vitals are not measured from the field yet | Speed is a ranking signal on phones | CON-62 (two-week studio baselines) covers the studio. Lighthouse runs per page are part of CON-283's check |
| 8 | The other pages (catalogue, `/conseil`, configurator, `/pieces` and each room, the content pages, the legal pages) and a few products had titles of 16 to 44 characters and descriptions of 65 to 119 | Short titles and descriptions waste the space search results give, and the result shows less of what the page offers | Fixed in CON-285: `pageSeo` in `lib/seoCopy.ts`, unit tests on every page and product, and `npm run e2e:seo-copy` reads every page in the sitemap. The legal pages stay indexed, so they follow the same lengths |

## Search terms and the page that should answer each

What a buyer in Oujda or anywhere in Morocco types, in the words they use. "Today" is what answers it now; "missing" is what CON-283 adds.

| Search (fr, then en) | Page | Today | Missing |
|---|---|---|---|
| miroir sur mesure Oujda · custom mirror Oujda | `/catalogue/miroirs`, `/sur-mesure` | the home title says it; the category page does not | category title and intro, sizes and "from" price |
| miroir salle de bain Oujda · bathroom mirror | `/pieces/salle-de-bain` | good page, title fine | link from the mirrors category |
| néon LED personnalisé Maroc · custom LED neon Morocco | `/catalogue/neons`, `/creer` | "Néons LED — Interya, Oujda" | "personnalisé", "logo", "Maroc", delivery and lead time in the text |
| néon logo café / enseigne néon · neon sign for a café | `/professionnels`, `/catalogue/neons` | the pro page does not name neon signs in its title | a line and a link on the pro page |
| tasseaux bois mural · wood slat wall | `/catalogue/bois` | 113 words | what, sizes, fitting, from price |
| papier peint Maroc · wallpaper Morocco | `/catalogue/papier-peint` | 105 words | custom print, sizes, delivery |
| tableau décoration salon · wall art | `/catalogue/tableaux` | 138 words | painted / printed, sizes |
| prix miroir sur mesure · mirror price | product pages, `/faq` | prices are on every product | an FAQ answer "how much does a custom mirror cost", with the from prices |

## AI answers

- `llms.txt` (this PR) gives the summary, the facts, a "from" price per category, the delivery zones with price and days, and the pages that answer each question.
- The FAQ already answers lead times and delivery plainly, with `FAQPage` data. CON-283 adds the price question.
- No crawler is blocked, and none needs to be named in `robots.txt`: `User-Agent: *` with `Allow: /` covers GPTBot, PerplexityBot, ClaudeBot and Google-Extended.
