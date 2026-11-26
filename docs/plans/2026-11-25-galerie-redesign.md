# Galerie Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the template-looking public front end of interya with the agreed "Galerie" design. It must look agency-made, carry award-site motion, and load fast. Prices, orders, the AI features and the admin stay unchanged.

**Spec:** `docs/specs/2026-11-25-galerie-redesign-design.md` (committed `57b2ade`). On approval, copy this plan to `docs/plans/2026-11-25-galerie-redesign.md` (the repo keeps plans in `docs/plans/`).

**Architecture:**
- Pages stay server components.
- A new `galerie.css` design layer (tokens, type, grid, arch shapes) replaces `app/atelier.css`. A small `components/site/` set replaces Nav and Footer in `components/Sections.tsx` and the shop UI primitives.
- Motion comes in two layers:
  - `components/motion/core`: CSS plus a few tiny client hooks, on every device.
  - `components/motion/desktop`: GSAP, Lenis and OGL, dynamically imported after idle, only for pointer devices wider than 1024px.
- Internal links move from `<a>` to `next/link`, so React `<ViewTransition>` can run the arch wipe and the shared product-photo morph.

**Tech Stack:** Next.js 16.4 (App Router, `[lang]`), React 19.3 (`ViewTransition` from `react`), `next/font/google` (Instrument Serif, Inter Tight), `next/image` with AVIF and WebP, `sharp` (already installed), `gsap` and `lenis` (already deps), `ogl` (new, about 10 KB gzip), vitest, and the CDP e2e harness in `scripts/e2e/browser.mjs`.

## Context

- The user called the current front end "vibe coded", and they are right.
- Problems found:
  - small spaced capitals everywhere;
  - a dark filter over a cluttered hero photo;
  - duplicate headings and an "OK" filter button;
  - a pixel logo next to a serif;
  - no motion design.
- Measured home page JavaScript is 226 KB gzip:
  - React and Next themselves take about 137 KB. That is the floor.
  - GSAP and ScrollTrigger take 42 KB, loaded eagerly through `components/SmoothScroll.tsx` on 7 pages.
  - Lenis and lucide take 9 KB.
- Six font files are preloaded, including Shantell and Cormorant.
- Photos are 250–630 KB JPEGs in plain `<img>` tags (`components/shop/ui.tsx` ProductCard), 6.9 MB in total.
- Sentry is already lazy and gated by a DSN (`instrumentation-client.ts`), so it is not the problem. The spec says otherwise and is corrected in Task 0.

Choices the user made:
- the Galerie direction;
- full award-site motion;
- a new wordmark;
- a clean new front end;
- product photos: the owner sends phone photos, and the existing Admin › Studio photo makes the catalogue shots.

## Global Constraints

- Colour tokens:
  - `--bg #F3EEE6`
  - `--surface #E9E2D6`
  - `--ink #1E1A16`
  - `--muted #6B6258`
  - `--line #D6CCBD`
  - `--brass #9A7444`
  - `--glow #FFD9A0`
- Type:
  - Fonts: Instrument Serif (400, plus italic) for display and Inter Tight (variable) for text. Only these two are preloaded on public pages.
  - h1 `clamp(2.75rem, 6vw, 6rem)` with line-height 1.02 and letter-spacing -0.02em.
  - h2 `clamp(2rem, 4vw, 3.75rem)`.
  - Body 17px/1.55.
- Headings and navigation in sentence case. Small spaced capitals only for tiny tags and numbers.
- No dark filter over photos. One dark band site-wide, the photo band on the home page.
- Grid and buttons:
  - Grid max 1440px, gutters `clamp(16px, 4vw, 56px)`, equal left and right edges.
  - Primary button: ink, square corners, 52px tall. Secondary: 1px outline. Every tap target at least 44px.
- Motion:
  - Every animation honours `prefers-reduced-motion: reduce`: final state, no scroll-linked motion, the page transition becomes a 150 ms fade.
  - Nothing fades in on scroll except the arch photo reveal.
  - Desktop extras (Lenis, pinned GSAP sections, cursor, magnetic buttons, OGL ripple) only when `(hover: hover) and (pointer: fine) and (min-width: 1025px)`, loaded with `import()` after `requestIdleCallback`.
- Budgets (corrected; framework floor measured at about 137 KB):
  - first-load JavaScript on `/fr` at most **190 KB gzip** (framework floor about 175 KB, measured);
  - none of gsap, lenis or ogl in the first load;
  - CSS at most 20 KB gzip;
  - LCP at most 2.0 s and CLS at most 0.05 on mobile Lighthouse;
  - performance score at least 90;
  - hero image at most 120 KB AVIF.
- Do not change:
  - `lib/shop/*`, `lib/ai/*`, `lib/payments/*`, `lib/admin/*`, server actions, API routes, migrations;
  - `app/admin/**` and `app/admin/admin.css`, which needs `--ground`, `--ink`, `--focus`, `--brass-tint` and `--font-text` from `globals.css`, so keep them;
  - `components/studio/Scene.tsx` and `PieceModel.tsx`;
  - every route path.
- Copy rules: no captions under images; contact details per the existing `lib/business*`; text in French and English through `lib/shop/copy.ts` and `lib/site.ts` dicts.
- Read `node_modules/next/dist/docs/01-app/02-guides/view-transitions.md` before Task 4 (AGENTS.md: this Next version differs).
- Build, start and e2e runs need `dangerouslyDisableSandbox` because the sandbox blocks `**/Cookies`. Use port 3113; the user's own server runs on 3112.

## File structure

```
app/galerie.css                 tokens, base type, grid, buttons, arch clip shapes, view-transition CSS (replaces app/atelier.css)
app/globals.css                 cut to: reset, admin-needed tokens, journal/legal prose; hand-drawn rules deleted
lib/fonts.ts                    Instrument Serif + Inter Tight; old fonts only where admin still needs them
components/brand/Wordmark.tsx   arch mark + "Interya" (inline SVG + text)
components/brand/ArchDefs.tsx   one hidden <svg> with clipPath #arch and #pebble (objectBoundingBox)
components/site/Header.tsx      server: wordmark, nav, lang, CartLink; client island HeaderScroll for hide/show
components/site/HeaderScroll.tsx client: sets data-scrolled / data-hidden on <header>
components/site/MobileMenu.tsx  client: full-screen menu, focus trap, aria-expanded
components/site/Footer.tsx      server: big closing line + columns + credit line
components/site/Pic.tsx         next/image wrapper: shape="rect|arch|pebble", reveal, priority, sizes
components/site/Btn.tsx         <Btn href|type variant="primary|secondary|text"> (next/link inside)
components/motion/Reveal.tsx    client: IntersectionObserver adds .is-in once (arch reveal)
components/motion/usePriceCount.ts client hook: animates a number between values (rAF, 400 ms)
components/motion/flyToCart.ts  WAAPI image flight to [data-cart-icon]
components/motion/MotionLoader.tsx client: gate (media + reduced motion) then idle import('./desktop')
components/motion/desktop/index.ts  starts lenis, cursor, magnetic, ripple, scroll scenes
components/motion/desktop/scenes.ts GSAP ScrollTrigger for [data-scene="families"] and [data-scene="wall"]
components/motion/desktop/cursor.ts custom cursor ("Voir" over [data-cursor="view"], "Glisser" over [data-cursor="drag"])
components/motion/desktop/magnetic.ts [data-magnetic] pull ≤ 6px
components/motion/desktop/ripple.ts OGL single canvas, hover ripple on [data-ripple] images
components/home/*.tsx           Hero, Families, WallStory, BestSellers, PhotoBand, Atelier, Reviews
scripts/photos-optimize.mjs     sharp: public/photos/*.jpg → max 2400px, quality 78, strip metadata
scripts/e2e/motion.mjs          reduced-motion, hero visible, 320 overflow, tap size
```

---

### Task 0: Baseline and spec correction

**Files:** Modify `docs/specs/2026-11-25-galerie-redesign-design.md`. Create `docs/perf/2026-11-25-baseline.md`.

- [ ] Build and start on 3113 (`npx next build && npx next start -p 3113`, sandbox off).
- [ ] Run `npx -y lighthouse@12 http://localhost:3113/fr --preset=perf --form-factor=mobile --output=json --quiet --chrome-flags="--headless=new"`. Do the same for `/fr/catalogue` and `/fr/produit/miroir-organique-laiton`. Record performance, LCP, CLS and TBT.
- [ ] Record per-page JS and CSS gzip with the chunk loop used in planning: grep `/_next/static/*.js` from the HTML, then `gzip -c | wc -c`.
- [ ] Spec, Performance section:
  - first-load JS target "≤ 90 KB" becomes "≤ 150 KB (framework floor about 137 KB); gsap, lenis and ogl never in first load";
  - Sentry method item 1 becomes "already lazy and DSN-gated; leave as is".
- [ ] Commit: `docs: perf baseline, correct the JS budget in the Galerie spec`.

### Task 1: Foundation (fonts, tokens, arch shapes, wordmark, CSS cut)

**Files:**
- Create: `app/galerie.css`, `components/brand/Wordmark.tsx`, `components/brand/ArchDefs.tsx`.
- Modify: `lib/fonts.ts`, `app/[lang]/layout.tsx`, `app/globals.css`, `app/global-not-found.tsx`.
- Delete: `app/atelier.css` at the end of Task 6, when nothing uses its classes.

**Produces:** CSS classes `.wrap`, `.grid`, `.h1`, `.h2`, `.lede`, `.tag`, `.btn`, `.btn--primary`, `.btn--secondary`, `.link`, `.shape-arch`, `.shape-pebble`, `[data-reveal]`/`.is-in`. Components `<Wordmark className?>` and `<ArchDefs/>` (rendered once in the layout body).

- [ ] `lib/fonts.ts`:

```ts
import { Instrument_Serif, Inter_Tight, Manrope } from "next/font/google";
export const display = Instrument_Serif({ subsets: ["latin", "latin-ext"], weight: "400", style: ["normal", "italic"], variable: "--font-display", display: "swap" });
export const text = Inter_Tight({ subsets: ["latin", "latin-ext"], variable: "--font-text", display: "swap" });
// admin only: not preloaded on public pages
const adminText = Manrope({ subsets: ["latin"], variable: "--font-admin", preload: false });
export const fontVars = `${display.variable} ${text.variable}`;
export const adminFontVars = `${text.variable} ${adminText.variable}`;
```

  Check `app/admin/layout.tsx` for its font use. If it uses `fontVars`, switch it to `adminFontVars`. Admin keeps `--font-text`.
- [ ] `app/galerie.css`:
  - `:root` tokens from Global Constraints, plus `--gutter: clamp(16px,4vw,56px)` and `--ease: cubic-bezier(.2,.7,.1,1)`;
  - `body { background: var(--bg); color: var(--ink); font: 400 17px/1.55 var(--font-text) }`;
  - `.wrap { max-width: 1440px; margin-inline: auto; padding-inline: var(--gutter) }`;
  - headings in `var(--font-display)`;
  - button rules: hover darkens, `:active { transform: scale(.98) }`;
  - `.link` underline drawn with `background-size` from 0 to 100% on hover;
  - `.shape-arch { clip-path: url(#arch) }`, `.shape-pebble { clip-path: url(#pebble) }`;
  - `[data-reveal] { clip-path: inset(88% 0 0 0 round 50% 50% 0 0); transition: clip-path 1.1s var(--ease) }`, `[data-reveal].is-in { clip-path: inset(0 round 0) }`;
  - `@media (prefers-reduced-motion: reduce) { [data-reveal] { clip-path: none !important } * { animation-duration: .01ms !important; transition-duration: .01ms !important } }`;
  - a `.js` guard so content is never hidden without JavaScript: the hidden state applies only under `html.js`.
- [ ] `ArchDefs.tsx`: `<svg width="0" height="0" aria-hidden="true" style={{position:"absolute"}}>` with `<clipPath id="arch" clipPathUnits="objectBoundingBox"><path d="M0,1 V0.5 A0.5,0.5 0 0 1 1,0.5 V1 Z"/></clipPath>` and the `#pebble` organic path (a closed cubic path inside the 0–1 box, shaped like the "Sable" mirror).
- [ ] `Wordmark.tsx`: an inline SVG arch outline (stroke `currentColor`, 1.25) plus `<span>Interya</span>` in the display font. Accessible name "Interya".
- [ ] `app/[lang]/layout.tsx`:
  - import `../galerie.css` instead of `../atelier.css`;
  - render `<ArchDefs/>` first in `<body>`;
  - keep Analytics, SpeedInsights and TrackClicks;
  - remove the `document.documentElement.classList.add('js')` comment about sketches but keep the script, since it is the `.js` guard.
- [ ] `app/globals.css`: delete the hand-drawn rules (`--wobble`, `.sk*`, sketch and stroke animations, Shantell use). Keep:
  - the reset;
  - the variables admin.css reads (`--ground`, `--ink`, `--focus`, `--brass-tint`, `--font-text`);
  - journal and legal prose styles (restyled in Task 9).

  Verify with `grep -n "var(--" app/admin/admin.css | grep -o "var(--[a-z-]*" | sort -u` that every variable still exists.
- [ ] Run `npx tsc --noEmit && npx next lint` and expect them to pass. The build may show unstyled shop pages; that is expected until Tasks 2–8.
- [ ] Commit: `galerie: tokens, fonts, arch shapes, wordmark`.

### Task 2: Header, footer, links and buttons

**Files:**
- Create: `components/site/Header.tsx`, `HeaderScroll.tsx`, `MobileMenu.tsx`, `Footer.tsx`, `Btn.tsx`.
- Modify: `components/shop/Shell.tsx`, `components/shop/CartLink.tsx`; every page that imports `Nav`/`Footer` from `components/Sections.tsx` (`grep -rln "from \"@/components/Sections\"" app components`).

**Consumes:** `Wordmark`, the tokens. `dicts[lang].nav` from `lib/site.ts`, `getBusiness`/`whatsappLink` from `lib/businessFacts`/`lib/business`.

**Produces:**
- `<Header lang path tone?: "over-photo" | "plain"/>`
- `<Footer lang path/>`
- `<Btn href? type? variant="primary" | "secondary" | "text" magnetic? onClick? children/>`, which renders `next/link` for an internal `href`, `<a>` for external ones, and `<button>` otherwise.
- `CartLink` keeps its API and adds `data-cart-icon` on the icon.

- [ ] Header:
  - nav items: Catalogue `/${lang}/catalogue`, Créer en 3D `/${lang}/creer`, J'ai une photo `/${lang}/photo`, L'atelier (the current atelier page path in `Sections.tsx` Nav);
  - FR/EN switch keeps the current path;
  - `aria-current="page"` on the active item;
  - sentence case, 15px Inter Tight.
- [ ] HeaderScroll: a passive scroll listener with rAF. It sets `data-hidden` when scrolling down more than 8px past 120px and removes it on scroll up, and sets `data-scrolled` when past 16px. CSS: `transform: translateY(-100%)` when hidden, background `--bg` plus a hairline when scrolled, transparent at the top of the home hero.
- [ ] MobileMenu (below 900px):
  - a button with `aria-expanded` and `aria-controls`;
  - a full-screen `--bg` panel with 40px serif links, the language switch and WhatsApp;
  - Escape closes it, focus returns to the button, body scroll is locked.
- [ ] Footer:
  - the h2 "Parlons de votre mur." / "Let's talk about your wall.";
  - WhatsApp and contact buttons (`Btn`);
  - four columns: Boutique, Atelier, Aide, Légal (links copied from the current Footer in `Sections.tsx`);
  - one credit and copyright line.
- [ ] Shell uses Header and Footer. Remove `Nav` and `Footer` from `components/Sections.tsx` once nothing imports them, and keep any other exports it has.
- [ ] Replace internal `<a href>` with `next/link` in `components/shop/*` and `components/Home.tsx` (counts per file from planning: Sections 27, shop 1–3 each). External links (wa.me, tel:, mailto:) stay `<a>`.
- [ ] Verify: build, start on 3113, open `/fr` and `/fr/catalogue` at 1440 and 390 with `node scripts/e2e/shop.mjs http://localhost:3113 1440 900 <shots>`. Expected: the header and footer render and the existing e2e still passes. If a selector changed (`.cart-n`), keep the class names `cart-n` and `.buy-add` / `.buy-now` stable.
- [ ] Commit: `galerie: header, footer, mobile menu, link and button primitives`.

### Task 3: Image pipeline

**Files:**
- Create: `components/site/Pic.tsx`, `scripts/photos-optimize.mjs`.
- Modify: `next.config.ts`, `components/shop/ui.tsx` (ProductCard), `components/shop/Gallery.tsx`.

**Produces:** `<Pic src alt w h sizes shape?="rect"|"arch"|"pebble" reveal? priority? ripple? className?/>`, built on `next/image` with `fill={false}` and the given width and height, so the box is reserved and nothing jumps.

- [ ] `next.config.ts`: `images: { formats: ["image/avif", "image/webp"], deviceSizes: [390, 640, 828, 1080, 1440, 1920, 2400], qualities: [70, 78] }`. Check the Next 16 docs under `node_modules/next/dist/docs` for `qualities` before relying on it.
- [ ] `scripts/photos-optimize.mjs`: for each `public/photos/*.jpg` and `public/materials/*.jpg`, `sharp(f).rotate().resize({ width: 2400, withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true })` written over the original only if smaller; print the before and after sizes. Run it and commit the images.
- [ ] Pic sets `data-reveal` when `reveal`, `data-ripple` when `ripple`, and `className="shape-arch"` and so on. It wraps in `<span className="pic">` with `aspect-ratio: w/h` and `overflow: hidden`; hover zoom 1.03 sits on `.pic img` inside linked parents.
- [ ] ProductCard:
  - uses `Pic` with `sizes="(min-width:1025px) 30vw, 50vw"`;
  - the second image shows on hover, opacity only;
  - a `next/link` wrapper with `data-cursor="view"`;
  - the image wrapped in `<ViewTransition name={\`product-${p.slug}\`}>`;
  - the title is no longer `PieceTitle`: name in serif, then `kind · price` on one muted line (delete `PieceTitle` and `Eyebrow` when unused).
- [ ] Gallery:
  - desktop: images stacked in one column, first image `priority`, wrapped in the same `ViewTransition` name;
  - phone (≤ 900px): a horizontal `scroll-snap-type: x mandatory` strip with dot buttons (`aria-label` "Photo n de N").
- [ ] Verify: build. `curl -sI "http://localhost:3113/_next/image?url=%2Fphotos%2Forganique-laiton.jpg&w=1440&q=78" -H "Accept: image/avif"` returns `content-type: image/avif`. Lighthouse catalogue CLS ≤ 0.05.
- [ ] Commit: `galerie: next/image everywhere, AVIF, re-encoded photos`.

### Task 4: Motion core (every device)

**Files:**
- Create: `components/motion/Reveal.tsx`, `usePriceCount.ts`, `flyToCart.ts`.
- Modify: `app/galerie.css` (hero entrance, view transition CSS), `components/shop/BuyBox.tsx`, `components/studio/Studio.tsx` (estimate price only), `app/[lang]/layout.tsx`.

**Produces:**
- `<Reveal/>`: one client component in the layout. It observes every `[data-reveal]` with threshold 0.2, adds `.is-in` once, and re-scans on route change with `usePathname`.
- `usePriceCount(value: number, ms = 400): number`.
- `flyToCart(img: HTMLImageElement): Promise<void>`.

- [ ] Hero entrance, CSS only: `.enter-line { display:block; overflow:hidden } .enter-line > span { display:block; transform: translateY(105%); animation: rise .9s var(--ease) forwards; animation-delay: calc(var(--i) * 80ms) } @keyframes rise { to { transform: none } }`. The hero image uses `[data-reveal]` with the `.is-in` class added immediately on load.
- [ ] Page transition, following the guide: wrap `{children}` in the layout with `<ViewTransition default="arch">`. In CSS, `::view-transition-old(.arch)` animates `clip-path` from `inset(0)` to `inset(0 0 100% 0 round 0 0 50% 50%)` over 600 ms, and `::view-transition-new(.arch)` fades in after 200 ms. Under reduced motion, a 150 ms crossfade. Shared `product-<slug>` names morph by default.
- [ ] usePriceCount: rAF tween with easeOutCubic. It returns the final value immediately when `matchMedia('(prefers-reduced-motion: reduce)')` matches. BuyBox's `.buy-price` renders `mad(usePriceCount(price), lang)` with `font-variant-numeric: tabular-nums`. In Studio, the `.studio-amount` estimate does the same.
- [ ] flyToCart: clone the image rect into a fixed `<img>` and animate it with WAAPI along a curve (keyframes at 0, 60% lifted by 80px, and 100% at the `[data-cart-icon]` rect, scale 0.1, 700 ms). Then remove it, and bump `.cart-n` with a 200 ms scale keyframe. Skip it under reduced motion. BuyBox's add calls it before adding.
- [ ] Unit test `components/motion/usePriceCount.test.ts` with vitest fake timers and a `requestAnimationFrame` shim: the value reaches the target after 400 ms, and under mocked reduced motion it returns the target at once. Run `npx vitest run components/motion` and expect PASS.
- [ ] Verify the e2e still passes, since the price change is now animated: in `scripts/e2e/shop.mjs`, add `await sleep(500)` before reading `price1`.
- [ ] Commit: `galerie: hero entrance, arch page transition, price count, fly to cart`.

### Task 5: Motion desktop layer (lazy)

**Files:**
- Create: `components/motion/MotionLoader.tsx`, `components/motion/desktop/{index,scenes,cursor,magnetic,ripple}.ts`.
- Delete `components/SmoothScroll.tsx` and its 7 imports (`app/[lang]/page.tsx`, `journal/page.tsx`, `journal/[slug]/page.tsx`, `pieces/page.tsx`, `pieces/[room]/page.tsx`, `[page]/page.tsx`, `legal/[doc]/page.tsx`).
- `npm i ogl --cache "$TMPDIR/npm-cache"`.

**Produces:** `<MotionLoader/>`, mounted once in the layout. Contract: `export function start(): () => void` in `desktop/index.ts`, returning a cleanup.

- [ ] MotionLoader:

```tsx
"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
export function MotionLoader() {
  const path = usePathname();
  useEffect(() => {
    const ok = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 1025px)").matches
      && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!ok) return;
    let stop: (() => void) | undefined; let dead = false;
    const go = () => import("./desktop").then((m) => { if (!dead) stop = m.start(); });
    const id = "requestIdleCallback" in window ? requestIdleCallback(go, { timeout: 2000 }) : window.setTimeout(go, 1200);
    return () => { dead = true; stop?.(); if ("cancelIdleCallback" in window) cancelIdleCallback(id as number); };
  }, [path]);
  return null;
}
```

- [ ] `desktop/index.ts` `start()`: Lenis (`new Lenis({ lerp: 0.1 })`, driven by gsap.ticker, with ScrollTrigger updated on Lenis scroll), then `scenes()`, `cursor()`, `magnetic()`, `ripple()`. It returns a cleanup that destroys all of them, so navigation does not leak.
- [ ] `scenes.ts`:
  - `[data-scene="families"]`: pin the section and translate `.families-track` by `-(track.scrollWidth - innerWidth + gutter)` with `scrub: 0.6`.
  - `[data-scene="wall"]`: a pinned timeline over 3 steps (`[data-step="1"|"2"|"3"]`): the piece's opacity and scale 0.96→1, then the dimension lines draw (`stroke-dashoffset`), then `.wall-dim` opacity 0→0.55 and `.piece-glow` opacity 0→1. `scrub: true`, `end: "+=200%"`.
- [ ] `cursor.ts`: one fixed 10px ink dot following the pointer with lerp. Over `[data-cursor="view"]` it scales into an 84px circle labelled "Voir" (or "View" when the `lang` attribute is en), and "Glisser"/"Drag" over `[data-cursor="drag"]`. It hides over `input, textarea, select, [contenteditable]`. The native cursor is not hidden, since accessibility comes first; the dot follows it.
- [ ] `magnetic.ts`: for `[data-magnetic]`, on pointermove inside the rect plus 40px, translate up to 6px toward the pointer; on leave, spring back (300 ms).
- [ ] `ripple.ts`: one OGL `Renderer` canvas, fixed and `pointer-events: none`, sized to the hovered `[data-ripple]` image's rect. A fragment shader samples the image texture with a sine displacement around the pointer (amplitude 0.012, decays over 600 ms). It starts on pointerenter and stops after leave plus the decay. If `renderer.gl` is missing, it returns a no-op.
- [ ] Layout: mount `<MotionLoader/>` after `{children}`.
- [ ] Verify:
  - Build. Check that the `/fr` first-load chunks contain no gsap, lenis or ogl (rerun the chunk loop from planning): no chunk in the HTML may match `gsap|lenis|ogl`. Expected first-load JS ≤ 150 KB.
  - Open `/fr` at 1440 in the e2e browser, wait 3 s, and check `document.querySelector('canvas')` exists on the catalogue after hovering a card (`b.ev` with a dispatched `pointerenter`).
- [ ] Commit: `galerie: desktop motion layer loaded on idle (lenis, scenes, cursor, magnetic, ripple)`.

### Task 6: Home page

**Files:**
- Create: `components/home/{Hero,Families,WallStory,BestSellers,PhotoBand,Atelier,Reviews}.tsx`.
- Rewrite `components/Home.tsx` to compose them.
- Modify `app/[lang]/page.tsx` (Header `tone="over-photo"` is not needed any more, since the hero is light).
- Add copy to `lib/shop/copy.ts` under `home` (fr and en).
- Delete `app/atelier.css` and remove its import.

**Consumes:**
- `getProducts`, `getReviews`, `getShopSettings` from `lib/shop/data`;
- `CATEGORIES`, `minPrice`, `productUrl` from `lib/shop/catalog`;
- `Pic`, `Btn`, `ProductCard`.

- [ ] Hero:
  - two-column `.grid`: 7 columns of text, 5 columns of `Pic shape="arch" priority reveal` (src `/photos/organique-laiton.jpg`, `sizes="(min-width:1025px) 38vw, 90vw"`);
  - h1 split into `.enter-line` spans: "Miroirs, néons et bois," / "faits à Oujda" / "pour votre *mur*." (italic on "mur" only);
  - the fact line "Dès {minPrice over all products} DH · livré partout au Maroc · posé à Oujda";
  - `Btn primary magnetic` "Voir le catalogue" and `Btn text` "Créer ma pièce en 3D";
  - on a phone the image comes first, at 70vh max.
- [ ] Families:
  - `section data-scene="families"`, with `.families-track` holding the 6 category tiles;
  - each tile is `Pic shape="arch"` with the name in serif and "dès X DH", wrapped in a Link with `data-cursor="drag"`;
  - below 1025px it is a plain 2-column grid, which is the CSS default; the desktop scene only adds the horizontal layout through the `html.motion-desktop` class that `start()` sets.
- [ ] WallStory:
  - `section data-scene="wall"` containing a wall photo (`/materials/` plaster or the existing showroom wall photo), the piece image positioned at its real-size ratio, an SVG dimension line, `.wall-dim` and `.piece-glow` (a radial gradient in `--glow`, `mix-blend-mode: screen`);
  - three `[data-step]` captions: "Choisissez." / "Voyez-la chez vous." / "Elle s'allume.";
  - it ends with `Btn` "Essayer en 3D";
  - phone and reduced motion: stacked, with `.piece-glow` on when `.is-in` (the Reveal observer).
- [ ] BestSellers: the first 4 products flagged `featured`, or else the first 4, as `ProductCard ripple`.
- [ ] PhotoBand: the one dark section (`background: var(--ink); color: var(--bg)`). A before and after pair (an inspiration photo, then the matching product), "J'ai une photo" copy and `Btn` "Envoyer ma photo" to `/${lang}/photo`.
- [ ] Atelier: two showroom photos (`showroom-arche.jpg`, `showroom-echelle.jpg`), with `shape="pebble"` on one, and three facts with numbers from `getShopSettings().promise`.
- [ ] Reviews: 3 reviews. If `sample`, a small "Exemples" tag, as today.
- [ ] Remove the old home pieces: confirm with `grep -rln "HomeSections\|LogoAssembly\|Journey\|RoomsRail\|Configurator\b" app components` that nothing else imports them, then delete `components/{HomeSections,LogoAssembly,Journey,RoomsRail,Configurator,Hero,Thread}.tsx` (Hero.tsx is the old one; the new hero lives in `components/home/`).
- [ ] Verify:
  - e2e home checks in `shop.mjs`: no sideways scroll, h1 present.
  - At 1440, screenshots at scroll 0, 1 and 2 screens and during the wall scene.
  - At 390, a full-page screenshot.
  - Read the screenshots against the spec.
- [ ] Commit: `galerie: home page`.

### Task 7: Catalogue and category

**Files:** Modify `components/shop/Catalogue.tsx`, `app/[lang]/catalogue/page.tsx`, `app/[lang]/catalogue/[cat]/page.tsx`.

- [ ] Header block: h1 "Catalogue" (or the family name on category pages) and one line under it. Delete the `Eyebrow` repeat.
- [ ] Family tabs: horizontal `Link` list with counts ("Miroirs 6"), `aria-current`, and scrollable on a phone.
- [ ] Filters:
  - room and budget become `Link` chips built from `searchParams` (toggle on and off, keep the other param);
  - there is no form and no "OK" button;
  - the result count updates server-side;
  - links use `scroll={false}` so the page does not jump.
- [ ] Grid: 3, 2 and 2 columns at 1440, 768 and 390, 4:5 images, `ProductCard ripple`, the first 3 `priority`.
- [ ] Empty state: "Aucune pièce pour ce choix" with a link that clears the filters.
- [ ] Verify: the e2e path `/en/catalogue?budget=0-1000` still renders an h1 and has no overflow. Manually, clicking a room chip changes the URL and the count.
- [ ] Commit: `galerie: catalogue and category pages`.

### Task 8: Product page and buying pages

**Files:**
- Modify: `app/[lang]/produit/[slug]/page.tsx`, `components/shop/BuyBox.tsx`, `components/shop/CartView.tsx`, `components/shop/Checkout.tsx`, `components/shop/Done.tsx`, `app/[lang]/panier/page.tsx`, `app/[lang]/commande/page.tsx`, `app/[lang]/commande/[ref]/page.tsx`.
- Create: `components/shop/StickyBuy.tsx`.

- [ ] Product layout:
  - `.grid`, with the Gallery on 7 columns and the info on 5 columns, `position: sticky; top: 88px`;
  - the title: `h1` serif name, then a muted kind line (no pipe);
  - price, sizes (keep `.opt-row .opt-btn` and `input`, which the e2e uses), swatches;
  - `Btn primary` "Commander" (keep the class `buy-now`) and `Btn secondary` "Ajouter au panier" (keep the class `buy-add`);
  - TrustList restyled with smaller lucide icons at 18px and stroke 1.25;
  - details as `<details>` fold-outs;
  - "Vous aimerez aussi" with 3 cards.
- [ ] Swatch to picture: if `p.images` has an image whose `finish === selected`, BuyBox dispatches a `CustomEvent("product:finish", { detail: id })` and Gallery listens and scrolls to or shows it. Only when the data has it; no new data is required.
- [ ] StickyBuy (≤ 900px): an IntersectionObserver on `.buy-now`. When it is out of view, it shows a fixed bottom bar with the name, price and "Commander" (the same handler, through `document.querySelector('.buy-now').click()`). It respects the safe-area inset, and the Assistant button moves above it with CSS `:has(.sticky-buy[data-on])`.
- [ ] Cart and checkout:
  - one column on a phone; on desktop the summary is sticky on the right;
  - inputs 52px tall with labels always visible and errors under the field (the existing state);
  - payment methods as `label.pay-card` cards with their name and a short line, keeping `input[name=payment][value=…]` (e2e).
- [ ] Done: the order number in serif at h1 size inside an arch reveal; the payment instructions and the WhatsApp button keep `.done-wa`.
- [ ] Verify: `node scripts/e2e/shop.mjs http://localhost:3113 1440 900` and `… 390 844` both end with "all good".
- [ ] Commit: `galerie: product, cart, checkout, confirmation`.

### Task 9: Studio panel, photo, guide, advisor, content pages

**Files:**
- Modify: `components/studio/Studio.tsx` (class names and markup of the panel only), `components/shop/PhotoTool.tsx`, `components/shop/Guide.tsx`, `components/shop/Assistant.tsx`, `components/ContentPages.tsx`, `components/RoomPages.tsx`, `components/Journal.tsx`, `components/Legal.tsx`, `app/[lang]/maintenance/page.tsx`, `app/[lang]/not-found.tsx`, `app/global-not-found.tsx`.
- Delete, after a grep shows no importers: `components/{pageArt,atelierArt,roomsArt,Process,DayStrip,WallFill,CncCut,MirrorSketch,LightsOn,Sk,DrawOnView,Rise,useScrollScene,PhotoStrip,ArchReveal}.tsx` and `components/useScrollScene.ts`. Keep a file if it is still imported, and say so in the commit.

- [ ] Studio:
  - the panel takes the tokens (surface panel, `Btn`), and the estimate box shows the large serif price with `usePriceCount`;
  - the mobile `.studio-bar` stays (the e2e uses `.studio-actions .btn` and `.studio-amount`, so keep those classes);
  - do not touch Scene or PieceModel.
- [ ] Photo: a large drop zone in an arch outline (an SVG `#arch` path with a dashed stroke) and three steps in a row (Envoyez, On reconnaît, Vous voyez en 3D); same logic.
- [ ] Guide: one question per screen, choices as large cards (min 120px tall), a progress line, a back button.
- [ ] Assistant: a 52px round ink button with a chat icon and a label that slides out on hover, at bottom right; the panel slides up as a sheet on a phone. It must not overlap StickyBuy.
- [ ] Content pages: replace the art components with `Pic` photos where a photo exists, or nothing. Prose width 68ch, h1 and h2 from the tokens. Journal cards use `ProductCard`-like markup with `Pic`.
- [ ] Verify:
  - `grep -rln "pageArt\|atelierArt\|MirrorSketch\|Sk\b" app components` returns nothing;
  - build passes;
  - `/fr/journal`, `/fr/legal/cgv` (or the existing legal slug) and `/fr/pieces` render with no overflow at 390.
- [ ] Commit: `galerie: studio panel, photo, guide, advisor, content pages; remove hand-drawn art`.

### Task 10: Stand-in photographs for the placeholder families

**Files:** `public/catalog/*.jpg` (new), `lib/shop/catalog.ts` (the `src` of the neon, wood and wallpaper seed images only), `docs/shop-setup.md`.

- [ ] Use the design-taste-frontend skill's `photos.mjs search` (`/Users/Apple/.claude/skills/design-taste-frontend/scripts/photos.mjs`) for: neon sign on a wall in a café, a wooden slat wall in a living room, patterned wallpaper in a room. Pick licensed photos (Unsplash/Pexels licence), 2 per family.
- [ ] Download them into `public/catalog/` and run `photos-optimize.mjs` on them.
- [ ] Point the seed `src` fields at them. Delete the 8 placeholder SVGs if nothing references them.
- [ ] `docs/shop-setup.md`: list each stand-in with its source URL and "to replace with the owner's photo through Admin › Studio photo"; add the credits line to the Footer.
- [ ] Run `npx vitest run lib/shop` and expect PASS (the catalogue test checks the images exist in data).
- [ ] Commit: `catalogue: stand-in photographs for neon, wood and wallpaper`.

### Task 11: Verification, budgets, PR

**Files:** Create `scripts/e2e/motion.mjs`, `docs/perf/2026-11-25-after.md`. Update the PR #95 description.

- [ ] `scripts/e2e/motion.mjs`, built on `./browser.mjs` (same usage as `shop.mjs`):
  - with `Emulation.setEmulatedMedia({ features: [{ name: "prefers-reduced-motion", value: "reduce" }] })`, on `/fr`, `/fr/catalogue` and the product page, no element with `[data-reveal]` has a computed `clip-path` other than `none` after 500 ms;
  - without reduced motion, after 1500 ms the hero h1's bounding box is in the viewport and `.enter-line > span` has computed transform `none`;
  - at width 320, `scrollWidth <= innerWidth + 1` on 6 pages;
  - at 390, every visible `a, button, input, select, [role=button]` outside running text measures at least 44px in height (`getBoundingClientRect`), excluding inline links inside `p`.
- [ ] Run, with sandbox off: `npx vitest run`, `npx tsc --noEmit`, `npx next lint`, `npx next build`, start on 3113, `node scripts/e2e/shop.mjs http://localhost:3113 1440 900`, the same at `390 844`, and `node scripts/e2e/motion.mjs http://localhost:3113 1440 900` and `… 390 844`. All must pass.
- [ ] Budgets: the chunk loop on `/fr` (≤ 150 KB, no gsap/lenis/ogl) and Lighthouse mobile on the three pages from Task 0 (performance ≥ 90, LCP ≤ 2.0 s, CLS ≤ 0.05). Write before and after into `docs/perf/2026-11-25-after.md`. If a budget fails, fix it before going further; do not waive it.
- [ ] Design-skill checks on the running site:
  - `node /Users/Apple/.claude/skills/design-taste-frontend/assets/layout/check.mjs --url http://localhost:3113/fr --profile .taste-skill/chrome-check --sizes 1440x900,1024x768,820x1180,768x1024,390x844 --shots shots/layout`;
  - `scripts/perf.mjs` against the same URL;
  - fix the findings that apply. The kit's "one section per screen" rule is advisory here, because the pinned scenes are longer by design.
- [ ] Read the screenshots at 1440 and 390 for home, catalogue, product and checkout, and compare them to the spec. Fix anything that looks templated: caps labels, crowding, uneven edges.
- [ ] Commit, push `feat/atelier-shop`, and update the PR #95 body with a "Galerie redesign" section (what changed, before and after numbers, the stand-in photo list). Wait for the Vercel preview to be ready and report its URL.

## Verification summary

End to end, on the production build on port 3113:
- unit tests;
- tsc and lint;
- `shop.mjs` (buying path) and `motion.mjs` (reduced motion, entrance, overflow, tap size) at 1440 and 390;
- the chunk budget;
- Lighthouse mobile on 3 pages;
- the design-skill layout check at 5 widths;
- reading the screenshots by eye.

Then the Vercel preview on PR #95.

## Note on /plan-tune

`/plan-tune` configures gstack's question preferences; it does not tune this plan. It was not run. Ask for it separately if you want to change how often I ask questions.
