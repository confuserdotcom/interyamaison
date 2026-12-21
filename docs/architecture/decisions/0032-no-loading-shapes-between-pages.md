# 0032. No loading shapes between two pages: the page stays, a hairline says the press was heard

- Status: Accepted
- Date: 2026-12-21
- Decided by: the owner's plan "premium, fast, real" (smooth arrivals), on measurements
- Linear: CON-398 (it replaces part of CON-197)

## Context

CON-197 added `loading.tsx` to the catalogue and the product page. While the server prepared the page, a blank page of plaster blocks showed. At that time the catalogue was rendered on every request.

Since CON-356 the catalogue and its categories are built once, and so are products, except a new product from the database the first time it opens. A page whose link has been on screen for a moment is prefetched in full, so a click on it needs nothing from the network.

The shapes still showed when a visitor tapped before Next could prefetch: a card just scrolled to, or a slow line. On 4G with a 4× slower CPU, the arrival film showed the old page fading out to blank, then the shapes, then the page. That is three steps, and a blank page in the middle.

## Options

1. **Keep `loading.tsx`** and accept the shapes on a quick tap.
2. **Prefetch everything on intent** (`router.prefetch` on touch). A touch comes only about 90 ms before the click, which is not enough on 4G, and the shapes would still show.
3. **Remove `loading.tsx`** for the catalogue and the product. Next then keeps the page the visitor is on until the next one is ready, as React does for any transition, and the page fade runs once from one to the other. A thin brass hairline at the top shows after 150 ms, so a press on a slow line is seen to be heard.

## Decision

Option 3.
- `components/motion/NavPending.tsx` sets `html[data-going]` 150 ms after a click on an internal link and clears it when the address changes, or after 10 s. A page that is ready never shows the hairline.
- `PageFade` also opens a new page at its top inside the commit, before the fade captures it. Before, Next scrolled only afterwards, so a page opened from far down the last one faded in halfway down and then jumped up.
- The fade's page box no longer glides between the two places. The old picture keeps its place on screen (`--page-was`).
- Back and forward, `#part` addresses and links marked `data-keep-scroll` (the catalogue's category tabs) keep their place.

## Consequences

- A new product's first ever opening, on a cold server, leaves the visitor on the page they were on with the hairline, instead of on shapes. Seconds, at most once per product per deploy.
- `PageSkeleton` and its styles are gone. The admin keeps its own `loading.tsx` files: they are a different app, with data that changes on every request.
- `scripts/e2e/slow-arrival.mjs` (in CI) taps the catalogue before it could be prefetched, on a 1.2 s line. The atelier stays, the hairline shows, the catalogue arrives whole, and the page is never blank or replaced by shapes.
