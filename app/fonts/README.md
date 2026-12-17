# Fonts

Latin subsets only (French and English), taken from Google Fonts so the site
declares one file per face instead of one per character set (CSS budget,
docs/perf/2026-11-26-redesign.md).

| File | Family | Licence |
|---|---|---|
| bodoni-moda-500-latin.woff2 | Bodoni Moda, weight 500 | SIL Open Font License 1.1 |
| inter-tight-latin.woff2 | Inter Tight, variable 100–900 | SIL Open Font License 1.1 |

The neon sign's letterings (`neon/`, CON-260). Each is loaded only when a sign uses it
(`components/neon/faces.ts`, `preload: false`); the Arabic ones carry the Arabic subset.

| File | Family | In the studio | Licence |
|---|---|---|---|
| neon/damion-latin.woff2 | Damion | Manuscrite / Handwritten | SIL Open Font License 1.1 |
| neon/oooh-baby-latin.woff2 | Oooh Baby | Signature | SIL Open Font License 1.1 |
| neon/sacramento-latin.woff2 | Sacramento | Bouclée / Loopy | SIL Open Font License 1.1 |
| neon/meow-script-latin.woff2 | Meow Script | Romantique / Romantic | SIL Open Font License 1.1 |
| neon/grand-hotel-latin.woff2 | Grand Hotel | Rétro / Retro | SIL Open Font License 1.1 |
| neon/nothing-you-could-do-latin.woff2 | Nothing You Could Do | Naturelle / Natural | SIL Open Font License 1.1 |
| neon/quicksand-300-latin.woff2 | Quicksand, weight 300 | Moderne / Modern | SIL Open Font License 1.1 |
| neon/poiret-one-latin.woff2 | Poiret One | Art déco / Art deco | SIL Open Font License 1.1 |
| neon/playpen-sans-arabic.woff2 | Playpen Sans Arabic | Arabe / Arabic | SIL Open Font License 1.1 |
| neon/aref-ruqaa-arabic.woff2 | Aref Ruqaa | Arabe calligraphié / Arabic calligraphy | SIL Open Font License 1.1 |

Licence text: https://openfontlicense.org/open-font-license-official-text/
