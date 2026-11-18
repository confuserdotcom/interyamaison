# Interya — logo files

The atelier's logo, redrawn as vector from its 3D original. The geometry was measured on the 1600 px original and lives in one place, `build.mjs`. Every file below comes from it, so a change there updates them all.

```
node brand/build.mjs   # writes brand/svg/*.svg
node brand/png.mjs     # writes brand/png/*.png (2048 px wide, needs Google Chrome)
```

## Layouts
| file | use |
|---|---|
| `interya-stacked-*` | mark over the wordmark and the tagline, like the original: posters, packaging, documents |
| `interya-horizontal-*` | mark beside the wordmark: website header, signs, email signature |
| `interya-mark-*` | the mark alone: stamps, engraving, CNC-cut sign |
| `interya-wordmark-*` | the name alone, where the mark is already present |
| `interya-avatar-*` | square, on a background: Instagram, Facebook, WhatsApp, favicon |
| `interya-logo-animated.svg` | the "cut on the CNC" animation, 3.7 s, plays once; still under reduced motion |
| `video/interya-logo-reel-1080x1920.mp4` | the same animation for Reels, Stories and TikTok: 4.7 s, 30 fps, on cream, ends on the full logo |
| `video/interya-logo-square-1080x1080.mp4` | the same, square, for feed posts |
| `video/cnc/interya-cnc-<shape>-1080x1920.mp4` | one 8 s reel per shape (arch, pebble, sun, oval): the file, the cut, the piece, with the logo; French captions |
| `video/cnc/interya-cnc-all-shapes-1080x1920.mp4` | the four back to back, 32 s |
| `reels/` | the template and renderer the CNC reels are made from |

## Colours
| name | hex | for |
|---|---|---|
| gold | `#B5874A` | the logo itself |
| ink | `#2B2420` | one-colour print, fax, stamps |
| cream | `#F4E6CF` | background, or the logo on dark |
| white | `#FFFFFF` | on photos and dark backgrounds |

## Rules
- Keep the gaps between overlapping pieces: they are what make the mark readable small.
- Minimum size: mark 24 px tall on screen, 12 mm in print. Below that, use the wordmark alone.
- Keep clear space around the logo equal to the height of the round disk.
- Don't recolour pieces separately, add shadows or outlines, or stretch it.

The tagline is Cormorant Garamond 500 converted to outlines (`tagline.json`), so no font is needed to open the files.
