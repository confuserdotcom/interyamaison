# 0009. Tightest inside curve for mirror glass: 12 mm, provisional

- Status: Accepted (provisional, until the workshop gives its own limit)
- Date: 2026-12-09
- Decided by: the owner asked for an industry-standard value because the workshop's own limit is not known; this ADR picks it
- Linear: CON-70

## Context

A client can upload their own mirror outline (`components/studio/CustomShape.tsx`, `lib/customOutline.ts`). Since CON-70, any inside curve tighter than the cutting limit is smoothed before the shape is used, and the smoothed places are shown on the preview. The limit is the constant `BIT_RADIUS_MM`.

Until now it was 3 mm, taken from the 2026-11-18 spec (`docs/specs/2026-11-18-visualizer-v2-design.md`). That value is the radius of a 6 mm router bit, which is a limit for wood, not for glass. The workshop has not said what it can cut, and the owner does not know either.

What the trade says:

- **Glass.** An inside corner in glass needs a radius at least equal to the glass's thickness; a tighter one concentrates stress, and the glass cracks there during cutting, edging or later. A fabricator that cuts on CNC glass machines (Z. Bavelloni) publishes a 12 mm minimum for 3 to 12 mm glass, rising with thickness ([Viracon, Notches](https://viracon.com/products/specialty-fabrication/notches/)). Mirror processing specs use the same "radius ≥ thickness" rule ([processing template spec](https://cdn.shopify.com/s/files/1/0419/8937/files/Processing_Template_Spec_91d350d2-9a5a-45ab-96d8-1a872a4a2ced.pdf)).
- **Wood, MDF, acrylic on a router.** The inside radius cannot be smaller than the bit's radius: a 6 mm bit leaves 3 mm ([Hubs](https://www.hubs.com/knowledge-base/sharp-corners-in-cnc-machining/), [Portland CNC](https://portlandcnc.squarespace.com/blog/2018/3/tackling-internal-corners-on-a-cnc-router)).
- **Abrasive waterjet.** About 0.5 to 0.75 mm (0.020 to 0.030 in) ([The Fabricator](https://www.thefabricator.com/thefabricator/article/waterjetcutting/cutting-more-than-metal-with-a-waterjet)). Waterjet is not usual for a small mirror atelier.

Interya's mirrors are 4 to 5 mm glass.

## Options

1. **3 mm (router bit).** Good: smooths the least. Bad: it is the wood limit; glass this tight cracks, so the site would promise shapes the workshop cannot deliver.
2. **5 mm (glass thickness, the bare rule).** Good: follows the rule exactly. Bad: no margin for hand-finished or ground edges.
3. **12 mm (published CNC glass floor).** Good: a figure a glass shop publishes for this thickness, with margin over the thickness rule. Bad: smooths more of a detailed shape, mostly at small sizes.

## Decision

`BIT_RADIUS_MM = 12`. Mirror glass is the material being cut, so its rule sets the limit, and 12 mm is the floor a CNC glass fabricator publishes for this thickness, well above the bare thickness rule. It is a provisional assumption, marked as such in the code comment.

## Consequences

- The site never promises an inside curve tighter than glass shops cut. Detailed shapes have their tight places smoothed and marked in brass on the preview before the client uses them.
- Small, detailed shapes lose more detail. The width range (`widthRange`) still shrinks a design only as far as its curves allow.
- To change it: ask the workshop for the tightest inside radius it cuts in 4–5 mm mirror, and set that one number in `lib/customOutline.ts`. Nothing else depends on the value; the tests take it from the constant.
- Older links and saved designs still open. One whose curves are tighter than 12 mm at its saved width opens at the narrowest width where they fit (`widthRange` in `lib/mirror.ts`), within the size limits. If even the largest allowed size is too tight (rare), it opens at the largest size; the workshop checks every order anyway.
