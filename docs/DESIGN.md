# Interya design system

One system for every public page: home, catalogue, product page, studio, content pages.
Source of truth for tokens is `app/galerie.css` (`:root`). This file says what they mean and when to use them.

Kind: physical product brand (handmade mirrors, neon, wall pieces) with a shop. Photographs lead; motion is
type- and photo-led. WebGL only in the 3D studio, which the brief asks for.

## Identity

Rhythm borrowed from the Inspo reference (dark photo hero, hairline nav, stepped headline, title masks,
image wipes, a footer that closes the loop). Identity is Interya's own:

- **Palette from the materials of the workshop:** tadelakt plaster, cedar wood, aged brass, one zellige green.
- **Signature motif: the neon tube line.** A thin brass stroke under every section title that "lights" as it
  draws in (stroke draw plus a short glow). It is also the nav rule over the hero. Nothing else glows.
- **No script or swash capitals.** Emphasis inside a headline is the brass colour, not italics.
- **Mashrabiya line pattern** only as a faint texture on dark (cedar) bands.

## Colour

| Token | Value | Use |
|---|---|---|
| `--tadelakt` (= `--bg`) | `#f1ebe1` | page ground |
| `--paper` | `#fbf8f3` | raised panels, cart drawer, lightbox UI |
| `--surface` | `#e7dfd2` | image placeholder, quiet fills |
| `--cedar` | `#2a201a` | the dark bands, hero scrim, footer |
| `--ink` | `#1e1a16` | text, primary button |
| `--muted` | `#675e54` | secondary text (5.4:1 on tadelakt) |
| `--line` | `#d6ccbd` | hairlines |
| `--brass` | `#9a7444` | motif, focus ring, emphasis on large type only (3.6:1: large type and decoration only on light) |
| `--brass-light` | `#c9a26b` | brass on cedar (6.7:1) |
| `--zellige` | `#1f4a3f` | one accent: "in stock" / success, used sparingly |
| `--glow` | `#ffd9a0` | lamp and neon light only |

Contrast checks: ink on tadelakt 14.6:1; tadelakt on cedar 13.4:1; muted on tadelakt 5.4:1; zellige on tadelakt 8.4:1;
brass-light on cedar 6.7:1. Hero text sits on a cedar scrim (70% to 0% from the left), checked ≥ 4.5:1 by
pixel sampling.

## Type

- **Display: Bodoni Moda**, one static weight (500), latin subset, preloaded. Titles in **sentence case**, tracked
  -0.01em: capitals only where French or English need them (first word, proper nouns: Oujda, Interya). Uppercase
  display titles read as shouting and as a template (CON-372); `pages.mjs` fails on an uppercase h1 or h2.
  Size clamp: h1 `clamp(2.75rem, 7vw, 5.5rem)`, section titles (`h2.title-h`) `clamp(1.875rem, 3.4vw, 3rem)`, h3 `1.5rem`.
- **No coloured word in a title.** Brass is kept for prices and the main action.
- **The neon line is the page's signature: once per page**, under the title that matters (owner's decision
  2026-12-20). Product and catalogue: under the h1. Home: under the atelier section's title. Other titles have
  none. `<Title signature>` draws it; `pages.mjs` fails on a page with two.
- **Text: Inter Tight**, 400/500. Body 17px (never under 16px), line-height 1.55.
- Eyebrow (`.tag`): 12px, 500, uppercase, +0.16em, muted. Nothing on the public site is smaller than 11px, and
  text people read (details, cart lines, notes, help) is 16px or more (CON-293).
- Prices: tabular numbers everywhere.

## Space and grid

12 columns, gutter `clamp(16px, 4vw, 56px)`, max width 1440. Section padding `--section: clamp(96px, 11vw, 168px)`.
Square corners (radius 0) everywhere except the arch and pebble photo shapes, which belong to the atelier only:
the atelier page's photo and the home atelier section. Every other photo is a plain rectangle (CON-373).

**No template blocks** (owner's decision 2026-12-20, CON-373): no scrolling word band, no row of big figures
("2 ans / 2 h / 7 jours"). A promise is said in a plain sentence where it helps. "Made to order" is said once on
the catalogue and on each product page, never as a tag on every card.

## Motion

Tokens: `--dur-1: .4s` (hover, UI), `--dur-2: .8s` (reveals), `--dur-3: 1.2s` (hero entrance, total cap),
`--ease-out-expo: cubic-bezier(.16, 1, .3, 1)`.

Primitives (all rest under `prefers-reduced-motion`; content readable from the first frame without scripts):

| Attribute | Effect | Where |
|---|---|---|
| `data-reveal="lines"` | each `.t-line` rises out of its mask, 90 ms stagger | every section title (via `<Title>`) |
| `data-reveal="clip"` | image wipes top→bottom, scale 1.08→1 | every section image |
| `data-reveal` (bare) | arch opens | arch photos (existing) |
| `data-parallax="0.15"` | image drifts with scroll (desktop only, GSAP) | images only, never text |
| `.curtain` | the next panel slides over the pinned hero | home |
| route change | 300 ms cross-fade (React `<ViewTransition>`) | all routes |

Hover: links draw their underline, photos zoom 1.03 in their frame, buttons darken and press to 0.98.

## Components

- `<Title eyebrow lines as id signature>`: eyebrow, display title in sentence case split into masked lines; the neon line only with `signature`.
- `Pic`: every picture (shape `rect | arch | pebble`), AVIF/WebP.
- `Btn`: `primary | secondary | text`; 52px tall; text buttons 44px tap.

## Photography

One recipe for every product shot (see `lib/ai/photoStudio.ts`): soft key from the left, warm 3200–3800 K,
gentle shadow, cream seamless `#efe9df` for packshots. Shots per product: packshot, ¾ angle, macro, room
(required); profile, scale, finish variants (optional). Product pages carry one line under the gallery:
"Visuels d'illustration — chaque pièce est faite à la main, de légères variations sont normales."

## Accessibility

Focus ring 2px brass, 2px offset. Tap targets ≥ 44px. All motion off under reduced motion; hero glow off.
Every canvas action in the studio has a panel equivalent.
