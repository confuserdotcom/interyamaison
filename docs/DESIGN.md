# Interya design system

One system for every public page: home, catalogue, product page, studio, content pages.
Source of truth for tokens is `app/galerie.css` (`:root`). This file says what they mean and when to use them.

Kind: physical product brand (handmade mirrors, neon, wall pieces) with a shop. Photographs lead; motion is
type- and photo-led. WebGL only in the 3D studio, which the brief asks for. Never on a page people scroll: live 3D there froze the scroll for a quarter of a second on a fast laptop and a whole second on a phone. The home page plays a film of the room, and the studio starts when the visitor comes in (CON-454).

## Identity

Rhythm borrowed from the Inspo reference (dark photo hero, hairline nav, stepped headline, title masks,
image wipes, a footer that closes the loop). Identity is Interya's own:

- **Palette from the atelier's own materials** (« Plâtre et laiton », CON-374): Oujda plaster, plaster in shade, the frames' brass, the LED's warm white, one zellige green. Not the beige, brown and gold of a "luxury" preset.
- **Signature motif: the neon tube line.** A thin brass stroke under every section title that "lights" as it
  draws in (stroke draw plus a short glow). It is also the nav rule over the hero. Besides it, only
  the brand line and the light switch glow (see Voice).
- **No script or swash capitals.** Emphasis inside a headline is the brass colour, not italics.
- **Mashrabiya line pattern** only as a faint texture on dark (cedar) bands.

## Voice

The brand line is **« On allume vos murs. » / "We light up your walls."** (owner's pick, 2026-12-24). It opens the home page and
closes every page as a question (« On allume votre mur ? »). The page does what it says: the hero's words rise unlit, then the
light comes on, and the home wood wall stays in daylight until the visitor presses its switch (`components/boiserie/Composer.tsx`).
In that wall, doors and drawers open when tapped, in CSS perspective: drawn to scale, no 3D engine, still under reduced motion.

- Say what we do for the wall, not the list of what we sell. The list belongs in the menu, the catalogue and search titles.
- Oujda is a fact, never a slogan: say it where it changes something for the client (who comes to hang the piece, the
  showroom, delivery, search titles). No « fait à Oujda » in a headline.
- Short sentences, plain verbs, « on ». One idea per title. No « sublimer », « d'exception », « savoir-faire unique ».
- « Allumer » is the thread, not a tic: at most one light image per section, and never on prices, delivery, guarantees or errors.
- Never promise light on a piece that has none.

## Colour

« Plâtre et laiton » (owner's go-ahead 2026-12-22, CON-374). Each colour was sampled from the atelier's own photos (`lib/photos.ts`, from its Facebook page, confirmed real), not from AI pictures: plaster #bebbb6 (showroom walls), brass #ae8a52 (frames), LED glow #ead4ad (backlit mirrors), walnut #563a1d and oak #bf9566 (the wood pieces). The ground is the plaster lightened, the dark bands are dark walnut (the owner's pick, 2026-12-22: "I don't want gray"), the accent is the brass, darkened enough for lines on the ground. Three options were shown: the first palette (cream and brown), the plaster with charcoal bands (shipped first), and the plaster with walnut bands. The owner chose walnut on 2026-12-22: no grey.

| Token | Value | Use |
|---|---|---|
| `--tadelakt` (= `--bg`) | `#eeebe6` | page ground: light plaster |
| `--paper` | `#f8f6f2` | raised panels, cart drawer, lightbox UI |
| `--surface` | `#e1ddd6` | image placeholder, quiet fills |
| `--cedar` | `#34241a` | the dark bands, photo scrims, footer: dark walnut |
| `--ink` | `#1b1a18` | text, primary button |
| `--muted` | `#5d5851` | secondary text |
| `--line` | `#cbc5bc` | hairlines |
| `--brass` | `#8d6c3b` | motif, focus ring, emphasis on large type (lines and marks on the ground) |
| `--brass-light` | `#c4a26c` | brass on the dark bands |
| `--zellige` | `#1f4a3f` | one accent: "in stock" / success, used sparingly |
| `--glow` | `#ead4ad` | lamp and neon light only: the LED's real warm white |
| `--error`, `--ok`, `--ok-bg` | `#a33a2b`, `#24502f`, `#e9f1e6` | status only, not the palette |

The token names are the first palette's (`--tadelakt`, `--cedar`): the values changed, no component did. A component never carries a raw colour: scrims, glows and shadows are `color-mix()` of these tokens, so a palette change reaches them too. Exceptions, each commented: plain white and black, the glass in the home illustration, Visa's own blue.

Contrast, checked by `lib/palette.test.ts` from the stylesheet itself (it fails below AA): ink on the ground 14.6:1; muted on the ground 5.9:1 and on a card 5.2:1; light text on the dark bands 12.5:1; brass-light on the dark bands 6.2:1; brass on the ground 4.1:1 (lines and marks, 3:1 needed); error 5.5:1; success 8.0:1. Hero text sits on a dark scrim (70% to 0% from the left), checked ≥ 4.5:1 by pixel sampling.

**Appearance** starts in light mode. The sun or moon in the header switches modes in one click and saves the choice in this browser. The hero film keeps playing. In the wood previews and mirror shelf, the same photograph stays in place while the lighting fades. Catalogue cards with a matching `-soir.jpg` show the selected lighting first and the opposite on hover or keyboard focus.

For the walnut dark palette, `:root` in `app/galerie.css` changes `--bg` `#1c1410`, `--paper` `#281d16`, `--surface` `#33261d`, `--ink` `#f0ebe3`, `--muted` `#b9ac9d`, `--line` `#4b3a2d`, `--brass` `#c4a26c`, `--zellige` `#8fc0b0` and the three status colours.
`--tadelakt` (light text) and `--cedar` (the dark bands) mean the same in both, so bands, scrims and the footer need nothing. What lies on the page takes `--bg`, never `--tadelakt`. The catalogue, lighting demo and 3D room keep their own light.

## Type

- The home h1 is the one larger title: `clamp(3.5rem, min(11.5vw, 22svh), 10rem)`, two lines. The footer's closing line is
  `clamp(2.75rem, 7.6vw, 7rem)`.
- **Display: Urbanist**, light: 300 for h1 and h2, 400 for h3 and small titles, latin subset cut to 300 to 500, preloaded
  (CON-448; the owner likes the thin, wide look of kedubois.ma, so a relative of its face, not the same one). The logo keeps
  Bodoni Moda as a drawing (`components/brand/Wordmark.tsx`). Titles in **sentence case**, tracked
  -0.03em: capitals only where French or English need them (first word, proper nouns: Oujda, Interya). Uppercase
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

12 columns, gutter `clamp(16px, 4vw, 56px)`, max width 1440px through 90em. Above 90em, the storefront grid grows to 1920px, with a 3.5rem gutter. Root type grows to 125% and the 3D panel caps at 28.75rem. Section padding `--section: clamp(96px, 11vw, 168px)`.
Square corners (radius 0) everywhere except the arch and pebble photo shapes, which belong to the atelier page only.
Every other photo is a plain rectangle (CON-373).

**No text on the left with a picture on the right on the home page** (owner's decision 2026-12-24, CON-448). Each section has its own
composition: a wall with a sheet laid over it, two photographs edge to edge, a row of four, one centred word, a list of names,
words between two pictures. Product and studio pages keep the picture beside the choices: that is a tool, not a layout.

**Finishes are shown, not described** (CON-450). One scene, same framing, one finish fading into another (`components/looks/Fade.tsx`). The new picture appears only once downloaded.
Never offer a combination that has no picture: that is why frame and light are picked on two mirrors.

**One question at a time** (CON-454). In the wall composer a step asks its main question; a finer one waits in a line that says its answer and opens on a tap; name and phone come last. No option is removed to make it calm.

**The action is where the wish is** (CON-448). A price request or an order starts and ends in its section, without the 3D studio.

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
| `.curtain` | the next panel slides over the pinned hero | home |
| route change | 300 ms cross-fade (React `<ViewTransition>`) | all routes |

Hover: links draw their underline, photos zoom 1.03 in their frame, buttons darken and press to 0.98.

**The page scrolls as the computer does** (visitors' feedback, December 2026): no smooth-scroll library, nothing that follows the pointer, no magnetic buttons, no ripple on pictures. They felt slow, above all on a modest PC.
Once the header can hide, a translucent capsule at bottom centre offers theme switching and a return to the top. It clears the finish controls and mobile purchase bar. The studio and checkout keep their own actions.

## Finding a piece

The menu has three links: Catalogue, Create, The atelier. There is one catalogue; mirrors, woodwork and the rest are its families, each with its own address. Its opening is short and the same height for every family, so nothing moves from one to the next: the film for the whole catalogue and the mirrors, the family's own picture for the others.
The filter bar stays on screen: families with a small picture, then room, budget, colour and sort. A choice says how many pieces it keeps, and one that keeps none is not offered.
A piece made in the studio has no photograph: the cart and the order draw it (`components/piece/DrawnPiece.tsx`), and so does the studio when 3D cannot start.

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

Focus ring 2px brass, 2px offset. Tap targets ≥ 44px. All motion off under reduced motion; hero film off. A film that loops has a pause button.
Every canvas action in the studio has a panel equivalent.

### Wood preview and living-room comparison

The elevation uses a single lazy room backdrop. The floor seam is at 90.4% of its height. Keep the finish scale at 120 cm per tile and slats at 27 mm with a 13 mm gap in both views. The light switch previews the lighting independently of the site's colour scheme. The composer has no link to the separate studio. Recessed bases support the chest and the lower kitchen cabinets.

The living-room slider and all nine wall styles share salon-avant.webp. Room.tsx traces the parts that change in a 500 × 500 square. The room stays registered at every crop. Keep the original stems visible under the finish and check the bed, patterned sofa, clothes rail and espresso machine at both slider extremes when replacing assets. Woodwork cards and details use the same Pic evening layer. Chooser thumbnails stay in their original light. The desktop previews use the full 1120px width and category navigation uses line icons.

For the twelve catalogue scenes with an evening view, `lib/shop/evening.ts` maps each evening image to the frontal photo of the exact same finish and its mask in `public/lighting`. Cards keep one photo mounted. Only the light changes. For the remaining 15 cards, cardLighting maps each lead photo to its own evening treatment. All 27 cards preview the opposite lighting on hover. Side angles and close-ups stay available in the product gallery. Check light placement at 4:5 and in the enlarged view whenever replacing frontal photos.

The home atelier section pairs the location and headline with the workshop story, promises and atelier link. Keep it text-only until a workshop photograph is available.

Product galleries use galleryLighting for the rail, main photo and enlarged view. The 56 paired evening entries collapse into their matching fronts when both are present. Keep separate room views. Each lighting layer stays on the original photograph. When adding a finish or a new photo, check the side and detail lighting as well as the front.

Language links opt out of both Next scrolling and the site's page reset. The selected appearance is reapplied before paint when the locale layout remounts. The translated main content fades in over 480 ms unless reduced motion is enabled. The home category links are Woodwork, Art and Wallpaper, in that order.

Reuse gallery lighting for catalogue photos in category covers, advice results, recently viewed items, cart and checkout. The site's theme sets the default exposure. Hover and keyboard focus on a product card preview the opposite exposure. The neon designer's day and night controls follow the preview wall so they remain readable in either site theme. Use --brass-text for small accent labels and --brass for decorative marks.

On the mirror frame and light photos, a circular lens follows a fine pointer at 2.4×. It uses the currently visible exposure and matches the photo's 34% vertical crop. Keep the high-resolution detail off the initial request path and allow native touch scrolling.

The homepage motion lives in components/home/motion.css under the home curtain. The small page movement runs only on arrival at home. Keep catalogue transitions and controls unchanged. The title observer already triggers the section entrances. Use native view timelines only for the paired desktop photos so that each lighting layer moves with its room. Leave comparison photos registered and respect reduced motion.
