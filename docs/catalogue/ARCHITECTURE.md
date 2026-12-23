# Catalogue architecture: configuration, pictures, preview, rules, prices, admin (stage 2)

- Date: 2026-12-14
- Linear: CON-164, in the project "Interya — Catalogue Asset Production" (`P-CON-10`).
- Builds on: [AUDIT.md](AUDIT.md), the stage 1 audit (CON-153), and [ADR 0013](../architecture/decisions/0013-pictures-tied-to-configuration.md), pictures tied to configuration.
- New decision: [ADR 0014](../architecture/decisions/0014-option-rules-as-data.md), which options go together.
- Checked against `main` at `1374fc5`.

This page says how a configured product is described, priced, pictured, previewed and run from the admin. Each section has three parts:
- **Today**: what the code does now, with the file and line. Every line was read for this page.
- **Proposal**: what to build, and what it costs.
- **Issues**: the Linear issues that carry the proposal out. Section 9 lists them all, with their order.

No product, size, option, price or rule below is real. Every catalogue entry is still test data until the atelier answers [OWNER_QUESTIONS.md](OWNER_QUESTIONS.md). Where an example is needed it is marked *example*.

## 1. One product, three kinds of choice

### Today

- A product (`lib/shop/catalog.ts:52`) is chosen on three axes:
  - **size**: `variants`, each with a fixed price (`catalog.ts:37`);
  - **finish**: `finishes`, each with an optional `delta` (`catalog.ts:38`);
  - **option groups**: `options`, each value with an optional `delta` and an optional studio parameter (`catalog.ts:44-50`, CON-156).
- A line in the cart and in the order stores `variant`, `finish` and `choices` (group id to value id). zod caps `choices` at 12 groups of 40-character ids (`lib/shop/order.ts:45`).
- `resolveChoices` fills a missing group with its first value and refuses a value the product does not offer (`lib/shop/choices.ts:25`). `priceLine` refuses an unknown size, finish or choice, and never prices it as something else (`order.ts:96-100`, CON-99).
- The ids `size`, `finish`, `variant` and `qty` are reserved, so a picture's `shows` can name the size and the finish next to the groups (`choices.ts:10`).
- Any combination of values is accepted. Nothing says that two values cannot go together.
- The catalogue spreadsheets read and write all three axes (`lib/admin/catalogueSheet.ts`, CON-154).

### Proposal

- **Keep the three axes.** Do not fold `finishes` into `options`.
  - A finish is a group with a swatch that every family has. Today it carries the gallery switch, the studio's `f` parameter and the sheets' `finish` column.
  - Moving it would touch every product, every saved cart and every order line, and it would gain nothing a visitor sees.
  - A picture already reads `finish` as `shows.finish` (ADR 0013), so for pictures and rules the three axes behave as one list of groups.
- **One name for a full choice: a *configuration*** = `{ size, finish?, ...choices }`, with size and finish under their reserved ids.
  - One function, `resolveConfiguration(product, sent)`, will check all three axes and the rules of section 5. It returns the configuration, or the reason it is refused.
  - `priceLine`, the buy box and the studio link will call it, instead of checking `variant`, `finish` and `choices` in three places.
  - Stored orders do not change shape: they keep `variant`, `finish` and `choices`.
- **Trade-off.** One more function stands between the code and the data, but it is the only place that decides whether a choice is valid. Today that decision is split across `priceLine`, `resolveChoices` and `finishOf`.

### Issues

- CON-165 (option rules; `resolveConfiguration` arrives with them).

## 2. Asset manifest contract

### Today

- **The picture record.** A picture says what it shows (`shows`), where it comes from (`source`), and its `sha256` and `bytes` (`catalog.ts:26`, ADR 0013).
- **Proposed pictures** wait in `proposed` until a person approves them (`catalog.ts:31`).
- **Checks.** `checkImages` refuses a `shows` group or value that the product does not offer, a duplicate shot, and an AI picture or render without its illustration label (`lib/shop/images.ts:53`). It runs on save and, through a unit test, on the seed products.
- **Stored names.** Files are named `<slug>/<shot>-<hash12>.<ext>` (`images.ts:75`).
- **Render batches.** A batch comes in as `batch.json` (described in [RENDERS.md](RENDERS.md)). `scripts/catalogue/import-batch.mjs` checks it, uploads the files under their hashed names and lists them as proposed.
- **Live check.** `scripts/catalogue/check-images.mjs` checks the live table, sending a HEAD request for each file. It is run by hand, because it needs a read key.
- **What is missing.** Nothing says which pictures **ought** to exist. A product can lack the packshot of half of its configurations, and no check notices.

### Proposal

- **The manifest stays the product row.** It is `data.images` plus `data.proposed`, as ADR 0013 decided. Product data lives in the database, not in git, so there is no second list to keep in step.
- **New: coverage.** A pure function `coverage(product, shots)` lists, for each required shot, the configurations that have no matching picture. It applies the matching rule of ADR 0013 and reads the required shots from `lib/ai/shotPlan.ts`.
  - **Which groups count.** Only groups that change how the piece looks are counted. An option group gains `looks?: boolean`, true by default.
    - Example: an anti-fog film may not show in a photo. If so, the group is marked `looks: false`, and the count does not multiply by it.
    - Size and finish always count.
  - **No explosion.** Rules (section 5) take forbidden configurations out before counting, and the list is capped. Past the cap it reports the number and the first entries, never an endless list.
- **New: the worklist, the opposite of a batch.** `npm run catalogue:worklist` writes the missing pictures in the same shape as `batch.json`'s `items` (`slug`, `shot`, `shows`, size and ratio), without `file` or `sha256`.
  - A render pipeline (CON-142) or a photographer works from that list.
  - What comes back goes through the existing `import-batch.mjs`.
  - The contract both ways is the one in RENDERS.md, so no new format is needed.
- **Trade-off.**
  - `looks` is one more thing a person must set truthfully. Leaving it at the default only makes the list longer, which is safe.
  - Per-shot narrowing would give a smaller list. For example, a frame close-up may not depend on size. It is left out: today's rule (a picture names every group that changes its look) already covers it on the matching side, and a shorter worklist is not worth a second set of flags yet.

### Issues

- CON-166 (coverage and worklist). **Built** (stage 3): `lib/shop/coverage.ts`, `npm run catalogue:worklist`, the `looks` flag in the admin ("invisible") and carried by the sheets, a coverage line in `check-images.mjs`. The Blender pipeline that answers the worklist is `scripts/renders/render.py`; its first batch is the test renders of Lune ([ADR 0015](../architecture/decisions/0015-asset-delivery-and-test-renders.md)).
- CON-162 (the photo script writes a batch and proposes through it). **Built** with CON-166.

## 3. How pictures reach the visitor

### Today

- **Optimisation.** Pictures go through `next/image` in AVIF or WebP, with sizes from 390 to 2400 px and qualities 70 and 78 (`next.config.ts:11-16`). The only remote source allowed is Supabase public storage.
- **Caching.** Uploads from the admin and the batch import set `cache-control: max-age=31536000` (`app/admin/(app)/produits/actions.ts:81`, `import-batch.mjs:48`). Hashed names make that safe: a changed file gets a new name. The optimiser keeps each resized copy at least 31 days (`minimumCacheTTL`, CON-442).
- **Loading.** The gallery loads its first picture with `priority` and the others lazily (`components/shop/Gallery.tsx:83`). It switches pictures only when the finish changes (`Gallery.tsx:32, 57`).
- **Gap (closed in CON-162).** The legacy AI script uploaded with `x-upsert: true` to a name without a hash. It now writes a batch instead, and `import-batch.mjs` stores it under hashed names.
- The page-weight budget is checked by `e2e:budget`.

### Proposal

- **Keep `next/image` with Vercel's optimiser.** Make no new sizes at import, and don't use Supabase image transforms.
  - Pre-made sizes would mean a second set of files to keep in step with each picture.
  - Supabase image transforms need a paid plan, and would duplicate what `next/image` already does.
  - Cost to watch: Vercel counts each source image that is optimised. With hashed names and long caching, each one is paid once.
- **When a choice changes the picture** (CON-159), the gallery swaps to the matching picture already present in the product data. No request is needed to find it, only the file itself.
  - Fetch that file early when a choice is hovered or focused, using a `next/image`-sized URL. This is a small change inside CON-159.
- **Placeholder.** Store one colour per picture (`bg`), taken at import from the file's average colour, so a swap never flashes white. It costs one field and no extra request. A blurred inline image would cost about 600 bytes per picture in the product data, multiplied by every picture on the catalogue page.
- **Trade-off.** No 2x art direction per configuration. One picture serves every screen size through `sizes`, as today.

### Issues

- CON-159 (the gallery picks the matching picture, gains the placeholder, and fetches early). **Built** with CON-166 ([ADR 0015](../architecture/decisions/0015-asset-delivery-and-test-renders.md)): `galleryFor` on the page and in the gallery, `bg` on every imported picture, early fetch at the `next/image` URL (`lib/imageSrc.ts` `optimizedUrl`), a line and a 3D link when no exact picture exists, the placeholder when a product has none, and the cart line pictures the chosen configuration.
- CON-162 (the AI script writes a batch). **Built** with CON-166.

## 4. The interactive preview

### Today

- **The studio.** It draws a mirror from its specification with procedural three.js. Every studio option is visible at once (`components/studio/MirrorModel.tsx`). There is no product GLB.
- **Neon, wood, art and wallpaper** have their own studio types (`catalog.ts:14`). The product link names the type (`lib/shop/pricing.ts:291-320`).
- **Opening a product in the studio.** `studioQuery` writes the chosen size, finish and studio parameters of each option group into the studio link, plus `from=<slug>`. The studio keeps the catalogue price while the size and finish match a size (`matchVariant`, `pricing.ts:210`).
- **Coming back.** The studio does not read a product's option groups back, so the way back to the product page loses those choices. CON-160 covers it.
- **Shapes.** The studio has no capsule or wavy outline, so two test products (Capsule, Vague) open as other shapes. CON-158 covers it.
- **Devices.** Device tiers and a flat 2D view handle weak devices (`lib/deviceTier.ts`, `components/studio/FlatView.tsx`).

### Proposal

- **The preview is the studio, reached by a link, not built into the product page.** This is what ADR 0013 decided, kept here.
  - The product page stays fast: no three.js on it.
  - Photos and renders show the real material; the studio shows the configuration in a room.
- **Two conditions make the link honest:**
  1. Every group that changes the look of a mirror product (`looks`, section 2) names a studio parameter. When one does not, the "See it in 3D" link says, in fr and en, which choices the 3D view does not show. The admin warns on save (section 7).
  2. The studio sends the choices back on the way to the product page (CON-160). The configuration a client built is not lost.
- **Not now:**
  - A 3D viewer inside the product page would load three.js (hundreds of kB) on the page that matters most for sales.
  - A spin made of rendered frames would need at least 24 renders per configuration.
  - Either can be measured again once renders exist (CON-142). Neither one is planned.
- **Trade-off.** A client who wants 3D leaves the product page. The studio's own "back to the product" link, and its price kept equal to the catalogue price, limit that cost.

### Issues

- CON-160 (choices come back from the studio).
- CON-158 (shapes).
- CON-169 (the 3D link names what it cannot show).

## 5. Which options go together

### Today

- **The studio.** Its rules are code, because they follow from the geometry: `normalize` (`lib/mirror.ts:166`) and `extrasOf` (`mirror.ts:228`, CON-84). Examples: raised glass needs a solid panel; round is as tall as wide.
- **Catalogue products** have no rules at all. Any mix of size, finish and choices is sold.
- **Admin switch-offs.** The admin can switch off studio values (`lib/shop/options.ts:38`). A link holding a value that is switched off moves to the first value still on.
- **The real rules are unknown.** The questions are in [OWNER_QUESTIONS.md](OWNER_QUESTIONS.md), part C (C1 to C5): anti-fog without LED, LED on a floor mirror, tinted glass with a backlight, impossible sizes per shape, and pairs that cost more together. The sheets cannot hold the answers yet.

### Proposal ([ADR 0014](../architecture/decisions/0014-option-rules-as-data.md))

- **Rules are data on the product.** Each rule is a "not with" rule, a pair the atelier refuses, with a reason in fr and en:

  ```ts
  type OptionRule = { if: Record<string, string>; not: Record<string, string[]>; why: T };
  // example, not a real rule: { if: { led: "none" }, not: { antifog: ["yes"] }, why: { fr: "L'anti-buée demande une LED.", en: "Anti-fog needs a LED." } }
  ```

  Keys are group ids, including `size` and `finish`.
- **One pure function, `ruleErrors(product, configuration)`.** Every place uses it:
  - **The buy box.** Choosing a value is always possible. Other choices that clash move to their first allowed value, and a polite live region says which one moved and why, in fr and en. A client never reaches a dead end where a value cannot be picked. This mirrors what the studio already does with `extrasOf`.
  - **The server.** `resolveConfiguration` refuses a configuration that breaks a rule, as it refuses an unknown value (CON-99). It never fixes a configuration silently at checkout, because that would change what the client agreed to.
  - **The admin on save** refuses:
    - a rule naming a group or value the product does not offer;
    - a product whose opening configuration breaks a rule;
    - a value that no allowed configuration can reach.
  - **Coverage** (section 2) leaves out the configurations that a rule forbids.
- **The rule list starts empty.** Each real rule comes from the atelier's answers to part C, written into the product by a person. None is made up.
- **Rejected:**
  - **Rules as code**, like the studio's: only a developer could change them, and they would differ for each product.
  - **A list of every allowed combination**: it grows with every option.
  - **A general constraint solver**: too much machinery for the size of this catalogue.
- **Trade-off.** "Not with" rules cannot express "this pair costs more together" (question C5). If the atelier says yes, that is a pricing change (section 6), not a rule.

### Issues

- CON-165 (the rules, `resolveConfiguration` and the server check).
- CON-168 (the buy box applies the rules).

## 6. Where prices are made

### Today

- `priceFor` is the only price function (house rule; `pricing.ts:265`). For a catalogue line it adds three things: the size's price, the finish's `delta` and the deltas of the choices (`pricing.ts:238-239`). Promotions are applied inside it (ADR 0006).
- **The buy box** calls the same `priceFor` in the browser (`components/shop/BuyBox.tsx:37`).
- **Checkout** prices every line again on the server with `priceLine`, throwing away any price the browser sent (`order.ts:87-105`). The order keeps the price and the words as they were priced.
- **The studio's estimates** come from rates with a frozen history (ADR 0008). Its catalogue price is kept only while the size and finish match.
- **The size question.** A supplement is the same whatever the size. Whether that is true for the atelier is question B5 in OWNER_QUESTIONS.md (line 82). It is unanswered.
- **Price history.** There is none for product prices themselves. Changes are logged by the `products` activity trigger. Orders keep their own price, so an old order never changes.

### Proposal

- **Nothing outside `priceFor` adds, subtracts or rounds a price**, including:
  - the buy box;
  - coverage;
  - the admin's "before and after" preview;
  - the sheets' change report (`describeChanges` only shows the price that is stored).
- **A rule never changes a price.** It only says which configurations exist. If a pair costs more together, it is priced as its own option value or size, after the atelier says so.
- **If B5 comes back "it depends on the size":**
  - an option value gains `deltaBySize?: Record<variantId, number>`;
  - `choicesDelta` reads it first and falls back to `delta`;
  - the sheets gain one column per size in `choices.csv`.

  That is a change to how prices are made, so it needs the owner's yes and its own issue, only once the answer is in. It is **not** planned now.
- **Every new price path gets a case in the price property tests** (`lib/shop/pricing.property.test.ts`) and in `e2e:price`, the parity test between the browser and the server. CON-165 and CON-168 must prove that the buy box price equals the server price for a configuration a rule has moved.

### Issues

- None of its own. The proof is part of CON-165 and CON-168.

## 7. What the admin needs

### Today

- **The product form** is plain text lines, parsed by `lib/admin/productForm.ts`. Pictures are a text list, with `shows` as `group=value` text (`images.ts:118-119`).
- **The contact sheet** (`produits/studio`) lets a person approve proposed pictures.
- **The sheets** (`npm run catalogue:check`, `catalogue:save`, `catalogue:export`) edit many products at once from the command line (CON-154).
- **Coordination.** The admin redesign (CON-43) is moving every admin page onto the new kit, in another session. A catalogue editor built before it lands would be built twice.

### Proposal

A catalogue editor in the redesigned admin, in plain French and English for the owner, never JSON. Five parts:

1. **Sizes, finishes and options** as tables, not text lines:
   - add, reorder and remove;
   - the supplement in DH;
   - the swatch;
   - the studio parameter, picked from a list of known parameters;
   - "changes how it looks" (`looks`).
2. **Rules**, as sentences built from pickers: "Si *LED* = *aucune*, pas de *anti-buée* = *oui*, parce que … ". The checks of section 5 run as the person types.
3. **Pictures**, with `shows` picked from the product's own groups rather than typed. Each picture card says what it shows. Removing a value lists the pictures that name it and asks to remove them or tag them again (ADR 0013).
4. **Coverage**: a grid of configurations by shots, in green or red, with "Exporter la liste" to write the worklist. Plus the contact sheet for proposed pictures, which already exists.
5. **Prices.** Any change to a size price or a supplement shows before and after through `priceFor`, and asks for confirmation. Prices are the owner's call (AGENTS.md).

**Order of work.** The engine work comes first and does not wait for the admin: the rules, coverage, the gallery and the sheets' new columns. Until the editor exists, the sheets are the way to edit, so the sheets gain `rules.csv` and the `looks` column in CON-165 and CON-166. The editor waits for the catalogue part of CON-43.

### Issues

- CON-170 (the catalogue editor: options, rules, pictures, coverage). It is blocked by CON-43, CON-165 and CON-166.

## 8. Reused, not rebuilt

| Need | Reused | Where |
|---|---|---|
| Price | `priceFor`, `priceLine`, the parity test, the property tests | `lib/shop/pricing.ts`, `lib/shop/order.ts` |
| Refusing what is not sold | `resolveChoices`, now under `resolveConfiguration` | `lib/shop/choices.ts`, `lib/shop/rules.ts` |
| A picture's configuration | `shows`, `checkImages`, `imgShows` | `lib/shop/images.ts`, ADR 0013 |
| Asset contract | `batch.json`, `import-batch.mjs`, hashed names, approval of proposed pictures | `scripts/catalogue/`, [RENDERS.md](RENDERS.md) |
| Image delivery | `next/image` and long caching | `next.config.ts` |
| Preview | The studio and `studioQuery` | `components/studio/`, `pricing.ts:291` |
| Studio rules | `normalize`, `extrasOf`, kept as code | `lib/mirror.ts` |
| Bulk editing | The three sheets, plus one more | `catalogue/`, `lib/admin/catalogueSheet.ts` |
| Room assets | The manifest and budget checks, kept for rooms only | `lib/roomFiles.json`, ADR 0003 |

## 9. The issue plan

All of these are in `P-CON-10`. "Blocked by" means it cannot finish before the other is done.

| Issue | What | Blocked by | Needs the owner |
|---|---|---|---|
| CON-165 | Option rules as data: `ruleErrors`, `resolveConfiguration`, server refusal, checks on save, `rules.csv` | none | no; the rules themselves do |
| CON-168 | The buy box applies the rules: moves clashing choices and says so | CON-165 | no |
| CON-166 | Coverage and the render worklist; the `looks` flag | CON-165 | no |
| CON-159 | The gallery shows the picture of the chosen configuration; placeholder colour; early fetch | none (CON-165 helps) | no |
| CON-160 | The studio sends option choices back | none | no |
| CON-169 | The 3D link names the choices it cannot show | CON-166 (for `looks`) | no |
| CON-158 | Capsule and wavy shapes in the studio | none | the shapes' real sizes |
| CON-162 | The AI photo script writes hashed names and proposes | none | no |
| CON-170 | The catalogue editor in the admin | CON-43, CON-165, CON-166 | no |
| CON-167 | Fill the real catalogue from the atelier's answers | the owner's answers | yes: writing to the live database |
| CON-142 | Render feasibility: one mirror, three views, to the batch contract | CON-166 (the worklist), CON-167 | yes: which products come first |

Each issue holds its acceptance criteria, its tests and its definition of done. Nothing here is built by this page.

## 10. Open questions (for the owner, not decided here)

- The part C rules and the B5 size supplements in OWNER_QUESTIONS.md. Sections 5 and 6 show where each answer goes.
- Which groups change how a piece looks. Part E of OWNER_QUESTIONS.md asks about photos. Until it is answered, every group counts, which is the safe default.
- Whether the live `products` table already holds real products (audit blocker B3).
