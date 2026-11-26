# Galerie: the public site redesign

Date: 2026-11-25. Branch: `feat/atelier-shop` (PR #95).

## Why

The shop built on this branch works, but its front end reads as a template:

- small spaced capitals on every label and menu item;
- a dark filter over a cluttered showroom photo, with three giant words as the hero;
- repeated headings ("CATALOGUE" over "LE CATALOGUE"), a bare "OK" filter button, a pipe in product names;
- the old rounded pixel logo next to a serif;
- no motion design.

It is also slow for what it shows:

- 226 KB of compressed JavaScript on the home page;
- Sentry's browser code, Lenis and GSAP load on every page;
- shop pages render in the browser;
- six font files are preloaded;
- photos are 250–630 KB JPEGs (6.9 MB in all).

The goal: a site that looks made by a design agency for this client, with memorable animation, and still fast on a mid-range Android phone.

## Decisions (agreed with the user)

| Topic | Decision |
|---|---|
| Art direction | **Galerie**: warm, light, photo-led, one serif, the arch as signature |
| Motion | **Full award-site**, in two levels (pointer devices get the extras, phones stay fast) |
| Logo | **New type wordmark** with an arch mark; the owner's logo file stays for print and social |
| Approach | **A clean new front end**. All business logic and the admin stay untouched |
| Product photos | The owner sends ordinary photos of the real pieces; the admin photo studio (Gemini) turns them into catalogue shots. Until then the current images are stand-ins |

## Look

### Colour tokens (on `:root`, in a new `app/galerie.css`)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#F3EEE6` (plaster) | page ground |
| `--surface` | `#E9E2D6` (stone) | panels, image wells, inputs |
| `--ink` | `#1E1A16` | text, primary button |
| `--muted` | `#6B6258` | secondary text (contrast ≥ 4.5:1 on `--bg`) |
| `--line` | `#D6CCBD` | hairlines |
| `--brass` | `#9A7444` | one accent: links on hover, active states, price tick |
| `--glow` | `#FFD9A0` | neon and LED light, only in light moments |

- No dark hero and no dark filter over photos.
- One dark band on the whole site: the "see it in your room" block, on `--ink`.

### Type

- **Display: Instrument Serif**, regular and italic, from `next/font/google`. For headings in sentence case.
- **Text: Inter Tight**, variable, from `next/font/google`. For everything else.
- Only these two files are preloaded. Shantell Sans and Cormorant leave the public site; Manrope stays only if the admin still needs it.
- Scale:
  - h1: `clamp(2.75rem, 6vw, 6rem)`, line-height 1.02, letter-spacing -0.02em.
  - h2: `clamp(2rem, 4vw, 3.75rem)`.
  - Body: 17px / 1.55.
  - Small: 14px.
- Small spaced capitals only for numbers and tiny tags (prices per size, "Sur mesure"), never for the navigation or headings.
- Italic used for one word per heading at most, chosen for meaning, never as decoration on a single letter.

### The arch

The arch comes from the client's own arched and pebble-shaped mirrors. It is used in four places:

1. **Image masks:** `clip-path` shapes `arch` (round top) and `pebble` (the organic mirror outline as an SVG path, `clipPathUnits="objectBoundingBox"`). Used on the hero image, family tiles and editorial photos. Catalogue grid photos stay rectangular so products read clearly.
2. **Wordmark:** "Interya" set in Instrument Serif, preceded by a small arch outline drawn in one stroke. An inline SVG component `components/brand/Wordmark.tsx`.
3. **Page transition:** an arch-shaped wipe.
4. **Reveal:** photos open by growing through an arch.

### Layout

- 12-column grid, `max-width: 1440px`, side gutters `clamp(16px, 4vw, 56px)`, equal left and right edges.
- Sections are one or two screens tall on desktop. On a phone they grow with their content.
- Buttons:
  - one primary (ink, cream text, square corners, 52px tall);
  - one secondary (1px ink outline);
  - text links with an underline that draws on hover.

## Pages

All under `app/[lang]`. Each page is a server component; interactive parts are small client islands.

### Header and footer
- **Header:** wordmark left. Centre: Catalogue, Créer en 3D, J'ai une photo, L'atelier. Right: FR/EN and the cart count.
  - Sticky, 64px tall. It hides on scroll down and shows on scroll up.
  - Transparent over the hero, then `--bg` with a hairline.
  - On a phone: a full-screen menu with large serif links.
- **Footer:** a big serif line "Parlons de votre mur." with WhatsApp and contact actions, then columns (shop, atelier, help, legal) and one credit line.

### Home (7 sections)
1. **Hero:**
   - h1 "Miroirs, néons et bois, faits à Oujda pour votre mur." One fact line: "Dès 690 DH · livré partout au Maroc · posé à Oujda".
   - Primary button "Voir le catalogue", secondary link "Créer ma pièce en 3D".
   - Right side: a product photo in an arch frame. The organic brass mirror is the stand-in until the real photos arrive.
2. **Les familles:** the six families. On desktop, a pinned sideways gallery of arch tiles with name and starting price. On a phone, a vertical list of tiles.
3. **Du mur à la pièce:** a pinned scroll story in three steps:
   - an empty plaster wall;
   - the piece fades in at its real size, with the dimensions drawn;
   - the room dims and the piece's light switches on (LED or neon glow).

   Copy on the side: "Choisissez. Voyez-la chez vous. Elle s'allume." It ends with a button to the 3D studio.
4. **Best-sellers:** four products with prices; same card as the catalogue.
5. **J'ai une photo:** the dark band. A Pinterest-style photo turns into the matching piece. Button "Envoyer ma photo".
6. **L'atelier:** a split section with two real showroom photos and three short facts: handmade in Oujda, 2-year guarantee, callback within 2 hours.
7. **Avis:** reviews, marked as examples until real ones exist. Closes into the footer line.

### Catalogue and category pages
- h1 "Catalogue" (no eyebrow repeating it) and one line under it.
- Family tabs as a horizontal list with counts.
- Filters (room, budget) apply instantly through links, with no "OK" button.
- Grid:
  - 3 columns on desktop, 2 on tablet, 2 on phone;
  - 4:5 images;
  - name in serif, type and price on one line below;
  - the second photo shows on hover.

### Product page
- Left: the gallery.
  - On desktop, large images stacked vertically that scroll past while the buy box stays put.
  - On a phone, a swipeable strip with dots.
- Right, the buy box:
  - name in serif, type under it in muted text (no pipe);
  - the price, which counts to the new value when the size changes;
  - sizes as boxes and finishes as round swatches; the swatch changes the main picture when a photo exists for it;
  - one primary button "Commander", one secondary "Ajouter au panier";
  - the delivery, payment, guarantee and callback lines;
  - "Voir chez moi en 3D" as a text link.
- Below: details in fold-outs, then "Vous aimerez aussi" (3 products).
- On a phone, a bottom bar with the price and "Commander" appears once the buy button scrolls away.

### Cart, checkout, confirmation
- Same logic, restyled: one column on a phone, a sticky summary on desktop.
- Large inputs with labels always visible, and errors under their own field.
- Payment methods as selectable cards with their icon.
- The confirmation opens with the arch reveal and shows the order number large.

### Créer (studio), J'ai une photo, Conseil
- The studio keeps its logic. Its panel, buttons and price box take the new tokens; the 3D canvas is unchanged.
- The photo page is a large drop zone in an arch outline with a 3-step explanation.
- The guide keeps its 3 questions, shown one per screen with large choices.
- The advisor button becomes a small round button with a label on hover, placed so it never covers the buy bar.

### Content pages
- Journal, legal, rooms and the generic `[page]` pages take the new tokens, type and header and footer.
- Their old hand-drawn illustrations (`pageArt`, `atelierArt`, the sketches) are removed.

## Motion

Code lives in `components/motion/`. Everything respects `prefers-reduced-motion: reduce`: elements show in their final state, nothing scroll-linked runs, and the page transition becomes a 150 ms fade.

### Every device
| Moment | How |
|---|---|
| Hero entrance | The heading's lines rise from a mask (CSS, staggered 80 ms); the arch image opens from a 12% sliver to full (`clip-path` transition, 1.1 s, `cubic-bezier(.2,.7,.1,1)`). Runs once on load. |
| Page transition | React `<ViewTransition>` (React 19.3, App Router, no config; see `node_modules/next/dist/docs/01-app/02-guides/view-transitions.md`). The old page leaves under an arch-shaped `clip-path` wipe in `--surface`. Product photos morph from the catalogue card into the product gallery as a shared element (`name="product-<slug>"`). |
| Image reveal | Arch-framed photos open when they first enter the screen (IntersectionObserver plus a CSS class). Cards and text never fade in on scroll. |
| Price change | The number counts from the old value to the new one over 400 ms (`requestAnimationFrame`, tabular numbers). |
| Add to cart | A copy of the product image flies along a curve to the cart icon (Web Animations API); the cart count bumps. |
| Hover | Linked cards lift 2px; photos zoom 1.03 inside their frame; buttons darken on hover and press 0.98 on click; underlines draw from the left. |

### Computers with a mouse (`(hover: hover) and (pointer: fine)`, screens wider than 1024px)
| Moment | How |
|---|---|
| Smooth scroll | Lenis, loaded on idle, only on these devices; native scrolling everywhere else |
| Families gallery | GSAP ScrollTrigger pins the section and moves the tiles sideways |
| Du mur à la pièce | GSAP ScrollTrigger pins and scrubs the three steps. The light is a CSS `filter`/radial-gradient glow, not WebGL |
| Custom cursor | A small ink dot that grows into a "Voir" circle over product cards and "Glisser" over the gallery. Hidden over inputs |
| Image ripple | On catalogue and best-seller cards, a soft liquid ripple follows the mouse. One shared WebGL canvas for the whole page using **OGL** (about 10 KB gz), loaded after idle. If WebGL is not available, the plain zoom stays |
| Magnetic buttons | Primary buttons and the cart move up to 6px toward the pointer |

On phones the two pinned sections become ordinary stacked sections. The light switches on when the section is in view, with a CSS transition.

### Loading rules
- GSAP, ScrollTrigger, Lenis and OGL are imported with dynamic `import()` from a single `MotionLoader` client component, after `requestIdleCallback`, and only on pages that use them.
- None of them ship in the first-load JavaScript.

## Performance

### Budgets (production build, measured on `/fr` and `/fr/produit/[slug]`)
| Metric | Target | Today |
|---|---|---|
| First-load JavaScript, gzip | ≤ 190 KB (framework floor about 175 KB, measured in Task 6); gsap, lenis and ogl never in first load | 226 KB |
| CSS, gzip | ≤ 20 KB | 16 KB (two files fighting) |
| Font files preloaded | 2 | 6 |
| LCP, mobile Lighthouse (Moto G power, slow 4G) | ≤ 2.0 s | not measured |
| CLS | ≤ 0.05 | not measured |
| Lighthouse mobile performance | ≥ 90 | not measured |
| Hero image | ≤ 120 KB AVIF at 1440 | 300–600 KB JPEG |

### Methods
1. **Sentry:** already lazy and DSN-gated; leave as is.
2. **Server components:**
   - The catalogue, product page, home and content pages render on the server.
   - Client islands only: the buy box options, the cart link, the cart and checkout forms, the studio, the photo tool, the advisor, the motion loader.
3. **Images:**
   - `next/image` everywhere with `sizes`, AVIF and WebP (`images.formats` in `next.config.ts`).
   - The hero image is `priority`; the rest lazy-load.
   - Source photos re-encoded to at most 2400px.
   - Every image has fixed proportions, so nothing jumps while loading.
4. **Fonts:** two families, `display: swap`, subsets latin and latin-ext, only the weights used.
5. **three.js:** only on `/creer`, `/configurateur` and the photo result. Never imported by a shared component.
6. **CSS:**
   - One new stylesheet `app/galerie.css` replaces `atelier.css`.
   - `globals.css` is cut to a reset and the tokens that the admin and content pages still need.
   - The hand-drawn rules (`--wobble`, sketches) are deleted.
7. **Old components removed:** LogoAssembly, Journey, Thread, Process, DayStrip, WallFill, CncCut, MirrorSketch, LightsOn, Configurator (2D), RoomsRail, SmoothScroll, pageArt, atelierArt. First check with `grep` that nothing still imports each one.

## What stays as is

- `lib/shop/*`, `lib/ai/*`, `lib/payments/*`, `lib/admin/*`, server actions, API routes, the Supabase migration.
- The admin (`app/admin/**`) and its stylesheet.
- The 3D scene and piece models (`components/studio/Scene.tsx`, `PieceModel.tsx`). Only the studio panel is restyled.
- The URLs. Every current route keeps its path.

## Product photos

The owner sends ordinary phone photos of each real piece, taken in daylight against a plain wall. They go through **Admin › Produits › Studio photo**, which already exists: Claude writes one prompt per angle and Gemini makes front, three-quarter, close-up and in-room shots that keep the piece identical. Someone checks each generated picture against the real piece before it is published.

Until then:
- the current images stay as stand-ins;
- the drawn neon, wood and wallpaper placeholders are replaced by photographs of the same kind of piece, listed in `docs/shop-setup.md` as stand-ins to replace.

## Testing

- `npm test`: the existing unit tests keep passing, since the logic is unchanged.
- `node scripts/e2e/shop.mjs <url> 1440 900` and `390 844`: the buying path still passes. Update selectors only where markup changes, with the same assertions.
- New `scripts/e2e/motion.mjs`, run at 1440 and 390:
  - with reduce motion on, no element stays hidden;
  - the hero entrance ends visible;
  - no horizontal scroll at 320;
  - every tap target is at least 44px.
- The design skill's checks (`design-taste-frontend`): `consistency.mjs`, `check.mjs` at 1440, 1024, 820, 768 and 390, and `perf.mjs`, on the built site.
- Lighthouse mobile on the production build for `/fr`, `/fr/catalogue` and one product page, before and after; both results go in the PR description.

## Out of scope

- Admin redesign.
- New features or changes to the buying logic.
- Arabic.
- A real photo shoot (owner's side).
