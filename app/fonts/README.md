# Fonts

Latin subsets only (French and English), taken from Google Fonts so the site
declares one file per face instead of one per character set (CSS budget,
docs/perf/2026-11-26-redesign.md).

Inter Tight is cut to the weights the site uses, so a weight outside 400–700 shows as 400 or 700.
To cut it again from Google's full file (fontTools):

```bash
python3 -m fontTools.varLib.instancer InterTight-latin.woff2 wght=400:700 -o cut.ttf
python3 -c "from fontTools.ttLib import TTFont; f=TTFont('cut.ttf'); f.flavor='woff2'; f.save('inter-tight-latin.woff2')"
```

| File | Family | Licence |
|---|---|---|
| urbanist-latin.woff2 | Urbanist, variable, cut to 300–500 (from `@fontsource-variable/urbanist`; CON-448) | SIL Open Font License 1.1 |
| inter-tight-latin.woff2 | Inter Tight, variable, cut to 400–700 (the weights the site uses; CON-380) | SIL Open Font License 1.1 |

The neon sign's letterings (`neon/`, CON-260). Each is loaded only when a sign uses it
(`components/neon/faces.ts`, `preload: false`); the Arabic ones carry the Arabic subset.

| File | Family | In the studio | Licence |
|---|---|---|---|
| neon/borel-latin.woff2 | Borel | Manuscrite / Handwritten | SIL Open Font License 1.1 |
| neon/oooh-baby-latin.woff2 | Oooh Baby | Signature | SIL Open Font License 1.1 |
| neon/sacramento-latin.woff2 | Sacramento | Bouclée / Loopy | SIL Open Font License 1.1 |
| neon/meow-script-latin.woff2 | Meow Script | Romantique / Romantic | SIL Open Font License 1.1 |
| neon/grand-hotel-latin.woff2 | Grand Hotel | Rétro / Retro | SIL Open Font License 1.1 |
| neon/nothing-you-could-do-latin.woff2 | Nothing You Could Do | Naturelle / Natural | SIL Open Font License 1.1 |
| neon/quicksand-300-latin.woff2 | Quicksand, weight 300 | Moderne / Modern | SIL Open Font License 1.1 |
| neon/poiret-one-latin.woff2 | Poiret One | Art déco / Art deco | SIL Open Font License 1.1 |
| neon/playpen-sans-arabic.woff2 | Playpen Sans Arabic | Arabe / Arabic | SIL Open Font License 1.1 |
| neon/vibes-arabic.woff2 | Vibes | Arabe calligraphié / Arabic calligraphy | SIL Open Font License 1.1 |

Licence text: https://openfontlicense.org/open-font-license-official-text/
