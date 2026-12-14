# Catalogue and configurator audit, 2026-12-14 (CON-153)

Stage 1 of the catalogue work: what the repo, the database, the admin and the asset pipelines hold today, checked against the code on `main` at `428978c`. Nothing was changed while auditing.

Each finding is marked:
- **code**: read in the file named.
- **run**: proved by a command, with its output.
- **unknown**: could not be checked from here; says who can answer.

Linear: project "Interya — Catalogue Asset Production" (`P-CON-10`), under the initiative "Interya platform". This audit is CON-153. The work it leads to is listed in section 12.

## 1. Git and work in flight

- **run** `site/` is on `main`, clean, level with `origin/main` (`428978c`).
- **run** Registered worktrees: `site-con-76` (PR #214, admin redesign: Settings, Journal) and `site-con-135` (PR #215, delivery form). Both belong to another session working on the admin redesign. Do not touch them.
- **run** Folders `site-con-40`, `site-con-66`, `site-con-78` exist next to `site/` but are not git worktrees any more. Not ours: left alone, flagged for the owner.
- **run** No branch, local or remote, holds a Blender product pipeline (searched every ref for `blender/` and `docs/blender/`).

## 2. Product catalogue

### Model (code: `lib/shop/catalog.ts`)

- Six families: `miroirs`, `neons`, `bois`, `papier-peint`, `tableaux`, `sur-mesure`.
- A `Product` has:
  - `variants`: each one an `id`, a label, a **fixed price** and dimensions text. In practice a variant is a size.
  - `finishes` (optional): each one an `id`, a label, a swatch colour and an optional price `delta`.
  - `images`: `Img` = `src`, `w`, `h`, `alt` in fr and en, and optionally `shot` (which picture of the shot system) and `finish` (which finish it shows).
  - `config`: the studio type and a preset query, to open the piece in 3D.
  - lead days, made-to-order flag, rooms, featured, fragile, active.
- There is **one option axis** (finish) on top of size. A catalogue product cannot say "frame × glass × LED" as separate choices. The round LED mirror "Lune" puts the LED tone and anti-fog in the same finish list (`warm`, `neutral`, `antifog`), so anti-fog cannot be combined with a chosen tone.
- There is **no SKU** separate from `slug` + `variant` + `finish`. The product page's structured data uses the slug as `sku` (`app/[lang]/produit/[slug]/page.tsx`).
- **code** The 15 products in `SEED_PRODUCTS` are labelled in the code as **test data (names, prices, sizes)**. Four are mirrors: Sable, Lune, Capsule, Vague. See `PRODUCTS.md`.

### Storage (code: `supabase/migrations/20261204000001_shop.sql`, `lib/shop/data.ts`)

- Table `products`: `slug`, `category`, `position`, `active`, `featured`, `data jsonb` (the whole `Product`), `version` (bumped by trigger), activity log trigger. RLS on: visitors read active products, the team edits.
- `getProducts()` reads active products (cached 10 min, tag `shop`); when the table is empty, missing or errors, it shows `SEED_PRODUCTS`.
- `data jsonb` is not validated by the database. It is validated only by the admin form parser (`lib/admin/productForm.ts`).
- **unknown** Whether the live `products` table holds real products. Not queried: this session has no database credentials. Owner can answer, or allow a read-only query.

## 3. Made-to-measure mirror (the 3D studio)

### Options and rules (code: `lib/mirror.ts`, `lib/site.ts`)

| Axis | Values in code |
|---|---|
| shape | arch, round, rect, oval, organic, sun, custom (drawn by the visitor) |
| frame | brass, oak, walnut, black, none |
| frame outline (`fo`) | follow, rect, square, rounded, round, oval, arch, hex, oct, sun, organic |
| fill | panel, open (spacers) |
| raised glass, double line, bevel, anti-fog | on or off |
| thickness | thin, regular, wide |
| glass | clear, bronze, smoked |
| LED | none, back, front; tone warm, neutral, cool |
| mount | wall, floor |
| size | width 30 to 140 cm, height 30 to 200 cm, step 5; quantity 1 to 4 |

These are the studio's values. Whether each one is a product the atelier really makes is **unknown** (owner).

Rules enforced in `normalize()` and `extrasOf()` (tested in `lib/mirror.test.ts`):
- A frameless mirror has no frame outline of its own.
- Spacers and raised glass need a frame with its own outline; raised glass needs a solid panel; a double line needs a frame (CON-84, ADR 0011).
- Round and sun shapes are as tall as wide; an arch is never flatter than its half circle.
- A floor mirror is a single row; a set shrinks until it fits the wall.

Not a rule today: anti-fog with no LED, LED on a floor mirror, bronze or smoked glass with a light behind. Whether these are allowed is **unknown** (owner).

### Switching choices off (code: `lib/shop/options.ts`, `app/admin/(app)/boutique/ShopForm.tsx`)

- The team can switch off any shape, frame, glass or LED value in Admin › Boutique, stored in `shop_settings.data.off`. A shared link with a switched-off value is moved to the first value still on (`offPatch`).
- Thickness, tone, outline, bevel and anti-fog cannot be switched off.

### 3D rendering (code: `components/studio/`)

- The mirror is **procedural** three.js geometry built from `MirrorSpec` (`MirrorModel.tsx`, outlines from `lib/mirror.ts`). Every option change is visible at once. There is no product GLB.
- The rooms around it are Blender-built GLB sets (section 5).
- Device tiers and fallbacks: `lib/deviceTier.ts`, `lib/quality.ts`; a flat 2D view exists (`components/studio/FlatView.tsx`).

## 4. Pricing (code: `lib/shop/pricing.ts`, `lib/shop/order.ts`, `app/[lang]/commande/actions.ts`)

- `priceFor` is the only price function (house rule). Three cases:
  - Catalogue product: variant price + finish delta.
  - Studio piece opened from a product: keeps the catalogue price while its size and finish match a variant (`matchVariant`).
  - Anything else drawn in the studio: an **estimate** from rates, shown as a range (± `spread`), confirmed by the atelier.
- Rates live in `shop_settings.data.rates`, edited in Admin › Boutique › Prix, with a frozen history (`shop_rate_sets`, `publish_shop_rates`, ADR 0008).
- `DEFAULT_RATES` are test values, **except** `panelM2`, `outlineExtra` and `spacer`, approved by the owner on 2026-12-09 as provisional (ADR 0010, 0011).
- Promotions are applied inside `priceFor` (ADR 0006).
- Checkout never trusts the browser: `placeOrder` validates with zod, re-prices every line on the server (`priceLine`), rejects unknown variants or finishes (CON-99), and rate-limits (CON-100).
- **run** Unit tests on this code pass (see section 8).

## 5. Assets

### Pictures in use today

| Source | Where | What |
|---|---|---|
| Real atelier photos | `public/photos/` (18 files), listed in `lib/photos.ts` | From the atelier's public Facebook page, confirmed real by the owner on 2026-11-18. All four mirror products use these. |
| Licensed stand-ins | `public/catalog/` (6 files) | Neon, wood and wallpaper only. Documented in `docs/shop-setup.md`. |
| AI-generated shots | Supabase bucket `products`, `<slug>/<shot>[-<finish>].jpg` | Gemini, from `lib/ai/shotPlan.ts` (shots: packshot, angle, macro, room required; profile, scale optional). Made by `scripts/photos/generate.mjs` or Admin › Produits › Studio photo. Kept only after a person approves; alt text says "illustration". |

### Configuration-aware pictures (code: `components/shop/Gallery.tsx`, `lib/admin/photoApprove.ts`)

- An image can carry `finish`. Picking a finish in the buy box shows that finish's picture, or says it is still to come. So a picture of one finish is not shown as another, **for the finish axis only**.
- There is no link from an image to a size (variant) or to a full studio configuration.
- `withApproved` replaces the picture of the same shot and finish; the approved URL must sit in the product's own folder (`isOwnPhotoUrl`).
- Pictures are served through `Pic` / `next/image` with `sizes`; Supabase storage is an allowed remote (`next.config`).

### Asset manifest that already exists (code: `scripts/rooms/`, `lib/roomFiles.json`, ADR 0003)

- Room sets are built in **Blender** (`scripts/rooms/build.py`, headless), packed, and published to storage under **content-hashed names**.
- `lib/roomFiles.json` lists each file with its stored name, size and sha256. `check-manifest.mjs` (in `npm run check`) fails when a file is missing or stale (CON-56). `budget.mjs` enforces size budgets.
- This is the pattern to reuse for product assets: hashed names, a manifest in git, a check in CI.

### Blender product pipeline

- **run** Not present. CON-146 to CON-152 refer to `blender/pipeline/` (`config_schema.py`, `signature.py`, `render.py`, `qa.py`) and `docs/blender/` (STATE, ARCHITECTURE, PRODUCTS, QA, OPUS-HANDOFF). None of these exist on any branch or on this machine.
- **run** Blender is installed (`/opt/homebrew/bin/blender`), used today only for room sets.
- CON-142 (Backlog and ideas, 2026-12-12) is the earlier idea for the same pipeline, with a feasibility-first plan (one mirror, one studio, three views).
- So: no product renders, no GLB per product, no render manifest. Any website work must start from a contract and clearly labelled fixtures.

## 6. Admin (code: `app/admin/(app)/`)

| Page | What it does |
|---|---|
| `produits/` | List, put online or offline. |
| `produits/[slug]` | Product form in plain text lines (`id \| label fr \| label en \| price \| dims fr \| dims en`), parsed and checked by `lib/admin/productForm.ts`. Images are a text list too. |
| `produits/studio` | AI photo studio and contact sheet: generate, keep or set aside, approve onto the product. |
| `boutique/` | Shop settings, including switching studio choices off. |
| `boutique/prix` | Rate editor with live examples and history. |
| `boutique/promotions` | Promotions. |

- No admin for: option axes per product, compatibility rules, asset versions, or which configuration a picture shows beyond `shot` and `finish` typed by hand.
- The admin redesign (CON-43, "Catalogue" included) is in progress in another session. Admin catalogue work must be sequenced with it.

## 7. APIs and flows that touch the catalogue

- Product page: `app/[lang]/produit/[slug]/page.tsx` with `BuyBox`, `Gallery`, `StickyBuy`.
- Catalogue lists: `app/[lang]/catalogue/`, `[cat]/`.
- Studio: `app/[lang]/configurateur/page.tsx` → `components/studio/Studio.tsx`; receives products with a `config`, rates and switched-off choices.
- Cart and checkout: `components/shop/cart.ts`, `app/[lang]/commande/actions.ts` (`placeOrder`, `saveAbandoned`).
- Quote path when no price: request form (`app/actions/request.ts`), WhatsApp link, lead form.
- Saved designs: `lib/design/`, ADR 0001.

## 8. Tests

- **run** `npx vitest run lib/shop lib/mirror.test.ts lib/admin/productForm.test.ts lib/admin/photoApprove.test.ts lib/ai/shotPlan.test.ts`: 14 files, **211 passed**, 2026-12-14 13:54.
- Existing browser tests that cover this area (not run in this audit): `e2e:shop`, `e2e:price` (price parity), `e2e:catalogue`, `e2e:studio`, `e2e:custom`, `e2e:prices`, `e2e:promo`.
- Property tests on pricing exist (`lib/shop/pricing.property.test.ts`).

## 9. What is missing (needs the owner)

Asked, in order, in `OWNER_QUESTIONS.md` (CON-154).

1. **The real mirror catalogue.** Which mirror products, sizes and prices are real. All of `SEED_PRODUCTS` is test data. Is the live `products` table filled?
2. **The real option list.** Are the frames (brass, oak, walnut, black), glasses (clear, bronze, smoked), LED placements and tones, anti-fog and bevel what the atelier makes? Any missing?
3. **Compatibility rules** beyond CON-84: anti-fog without LED, LED on floor mirrors, tinted glass with a backlight, size limits per shape or per LED.
4. **Real studio rates.** Most of `DEFAULT_RATES` are still test values.
5. **The Blender pipeline's owner and timing** (Qwen): which products and views come first, and in what format.

## 10. Blockers

| # | Blocker | Effect | Way forward without it |
|---|---|---|---|
| B1 | No verified mirror specs or prices | No new prices can be shown as real | Keep the existing estimate range and quote request; do not add prices. |
| B2 | No product renders or GLBs exist | Nothing real to integrate | Define the asset contract; use fixtures marked "development fixture" that never ship to production. |
| B3 | Live `products` content unknown | Cannot say what visitors see today | Owner answers, or allows one read-only query. |
| B4 | Admin redesign (CON-43) in progress elsewhere | Admin catalogue changes would conflict | Do the data model and site first; admin after CON-43's catalogue part lands. |

## 11. What can be reused

- `priceFor` and the server re-pricing at checkout: extend, do not replace.
- `MirrorSpec`, `normalize`, `extrasOf`: the single source of option values and rules; a pipeline schema should be generated from them, not copied by hand.
- `Img.shot` and `Img.finish`, `withApproved`, `Gallery`'s finish switch: the start of configuration-aware pictures.
- The room-set manifest (hashed names, sha256, CI check) for product assets.
- The AI photo studio's approve flow (a person keeps each picture) for rendered pictures too.
- The procedural mirror in the studio: already a live preview of every option, so product GLBs are not needed for mirrors.

## 12. The work that follows, in order

The Linear project "Interya — Catalogue Asset Production" holds these, with blockers linked:

1. **CON-154** Owner input: the real mirror catalogue (answers sections 9 and `PRODUCTS.md`). Blocks most of what follows.
2. **CON-155** ADR: pictures and 3D files tied to a full product configuration (signature, storage, manifest, approval, fallback, what a render pipeline hands over).
3. **CON-156** Separate option choices on catalogue products, priced by `priceFor`. **CON-157** Product asset manifest with a CI check, on the room-set pattern.
4. **CON-159** Product page shows the picture of the chosen configuration, or says none exists. **CON-158** Studio shapes that match the products (capsule, wavy).
5. **CON-142** Blender render feasibility: one real mirror, one white studio, three views, before any batch pipeline.

CON-146 to CON-152 were canceled on 2026-12-14: they were written from a plan that referred to files and a pipeline that do not exist (`docs/blender/`, `blender/pipeline/`). The issues above replace them.
