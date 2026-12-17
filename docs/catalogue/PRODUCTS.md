# Mirror products in the code, 2026-12-14 (CON-153)

What `SEED_PRODUCTS` in `lib/shop/catalog.ts` says about the four mirrors. The file itself labels names, prices and sizes as **test data**. Nothing here is a verified product spec: it is the list the owner has to confirm, correct or replace. The questions below are gathered, for the meeting, in `OWNER_QUESTIONS.md`.

Prices are in MAD. "Studio preset" is the query the product opens the 3D studio with.

## Sable (`miroir-organique-laiton`)

- Organic mirror, made to order, 5 to 8 days.
- Sizes: 60 × 90 (1890), 80 × 120 (2790), 100 × 160 (3990). Weights in the text: 9, 15, 25 kg.
- Finishes: brushed brass, light oak, walnut (+150), matt black.
- Materials text: 5 mm lead-free silvered glass, **aluminium frame with brushed-brass finish**, hidden wall fixing.
- Pictures: real photos `organicBrass`, `wavyStanding`, `showroom`; none tagged with a finish.
- Studio preset: `r=hall&s=organic&w=80&h=120&f=brass`.

Questions for the owner:
- The materials say aluminium with a brass finish, but oak and walnut are offered. Are those wood frames, or a wood-look finish on aluminium?
- All three photos show brass. Is there a real photo of any other frame?

## Lune (`miroir-rond-led`)

- Round backlit mirror, made to order, 5 to 8 days.
- Sizes: Ø 60 (1490), Ø 80 (2190), Ø 100 (2990).
- Finishes: warm white LED, neutral LED, LED + anti-fog (+450).
- Materials text: 5 mm silvered glass, IP65 24 V LED strip, touch switch.
- Pictures: real photos `bathRound`, `bathPebble`, `bathOrganic`.
- Studio preset: `r=bath&s=round&w=80&h=80&f=none&l=back`.

Questions for the owner:
- Anti-fog is a finish here, so a client cannot pick neutral LED with anti-fog. Is anti-fog an add-on for any tone?
- The studio also has a cool tone and a front light. Are those sold on this product?
- Two of the three photos are other shapes (pebble, organic). Keep them as "same family" pictures, or show only round?

## Capsule (`miroir-capsule-led`)

- LED capsule mirror, made to order, 5 to 8 days.
- Sizes: 50 × 90 (1690), 60 × 120 (2390). No weights.
- No finishes (no tone choice, no anti-fog).
- Materials text: 5 mm silvered glass, IP65 LED.
- Pictures: real photos `bathCapsule`, `bathOrganicUnit`.
- Studio preset uses shape `capsule`: `r=bath&s=capsule&w=60&h=120&f=none&l=back`. Until CON-158 it was an oval, because the studio had no capsule shape.

Questions for the owner:
- Does the capsule come with tone or anti-fog choices like Lune?
- ~~Should the studio get a true capsule shape?~~ Yes (owner, 2026-12-17, CON-158). It is cut at the oval's shape rate.

## Vague (`miroir-ondule-sur-pied`)

- Wavy floor mirror, made to order, 6 to 10 days.
- One size: 70 × 170 (3290), 28 kg.
- Finishes: the same four frames as Sable.
- Materials text: 5 mm glass, moisture-resistant MDF back.
- Pictures: real photos `wavyStanding`, `organicBrass`.
- Studio preset uses shape `wavy` with floor mount: `r=bedroom&s=wavy&w=70&h=170&m=floor&f=oak`. Until CON-158 it used the organic outline, which is not wavy. The wavy outline is cut at the organic shape rate (owner, 2026-12-17).

Questions for the owner:
- Which frames are really made for the floor mirror?
- Other sizes?

## Options the studio offers that no catalogue mirror uses

Glass colour (bronze, smoked), bevel, raised glass, double line, spacers, front LED, cool tone, thickness, frame outline, quantity and arrangement. These exist only as made-to-measure estimates. Which of them the atelier really makes is an open question (see `AUDIT.md`, section 9).
