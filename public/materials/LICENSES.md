# Materials

Every file here is CC0 (public domain): free to use, change and ship, no
credit required. They are listed so their origin stays on record. Rebuild
them from the downloads with `scripts/materials.sh`.

| File | Source | Licence |
|---|---|---|
| oak-color.webp, oak-rough.webp, oak-normal.webp | Poly Haven, "Oak Veneer 01" (`oak_veneer_01`), 1k JPG: Diffuse, Rough, nor_gl — https://polyhaven.com/a/oak_veneer_01 | CC0 |
| walnut-color.webp, walnut-rough.webp, walnut-normal.webp | Poly Haven, "Walnut Veneer" (`walnut_veneer`), 1k JPG: Diffuse, Rough, nor_gl — https://polyhaven.com/a/walnut_veneer | CC0 |
| brushed-rough.webp, brushed-normal.webp | ambientCG, "Metal 009" (`Metal009`), 1K-JPG: Roughness, NormalGL — https://ambientcg.com/view?id=Metal009 | CC0 |
| floor-herringbone-{color,rough,normal}.webp | Poly Haven, "Herringbone Parquet" (`herringbone_parquet`), 1k JPG: Diffuse, Rough, nor_gl — https://polyhaven.com/a/herringbone_parquet | CC0 |
| floor-oak-{color,rough,normal}.webp | Poly Haven, "Wood Floor" (`wood_floor`), 1k JPG: Diffuse, Rough, nor_gl — https://polyhaven.com/a/wood_floor | CC0 |
| floor-terrazzo-{color,rough,normal}.webp | ambientCG, "Terrazzo 013" (`Terrazzo013`), 1K-JPG: Color, Roughness, NormalGL — https://ambientcg.com/view?id=Terrazzo013 | CC0 |
| floor-travertine-{color,rough,normal}.webp | ambientCG, "Travertine 009" (`Travertine009`), 1K-JPG: Color, Roughness, NormalGL — https://ambientcg.com/view?id=Travertine009 | CC0 |
| floor-concrete-{color,rough,normal}.webp | ambientCG, "Concrete 034" (`Concrete034`), 1K-JPG: Color, Roughness, NormalGL — https://ambientcg.com/view?id=Concrete034 | CC0 |
| floor-*-swatch.webp | the floor colour maps above, at 64 px, for the picker | CC0 |
| plaster-rough.webp, plaster-normal.webp | Poly Haven, "Plastered Wall 04" (`plastered_wall_04`), 1k JPG: Rough, nor_gl — https://polyhaven.com/a/plastered_wall_04 | CC0 |
| studio.hdr | Poly Haven, "Brown Photostudio 02" (`brown_photostudio_02`), 1k HDR, scaled to 512 × 256 — https://polyhaven.com/a/brown_photostudio_02 | CC0 |

Maps are 1024 px WebP. The brass colour itself comes from code; only its
brushing (roughness and normal) is scanned. Likewise the walls keep their
paint: only the plaster's trowel marks are scanned. Zellige has no CC0 scan
yet and stays drawn in code. `cedar-*` (512 px) is Poly Haven's `japanese_cedar_planks`
(CC0) recoloured, with a carving normal drawn by `scripts/rooms/proc.py`.

# Room sets (`public/rooms/`)

Built by `scripts/rooms/build.py` from the CC0 models listed in
`scripts/rooms/sources.json`, placed by `scripts/rooms/layouts/<room>.json`, with
light, shadows and the probe baked in Blender. Packed by `scripts/rooms/pack.mjs`
(meshopt geometry, WebP textures; KTX2 once `toktx` is available).

| File | Models (Poly Haven, 1k glTF) | Licence |
|---|---|---|
| living-riad.glb, living-riad-lite.glb, living-riad-probe.hdr | `brass_vase_04`, `antique_ceramic_vase_01`, `brass_pot_02`, `planter_pot_clay`, `calathea_orbifolia_01`, `tea_set_01`, `wicker_basket_01`; the seddari, poufs, tray table, kilim and cedar console are drawn by `scripts/rooms/proc.py` with the textures `velour_velvet`, `quatrefoil_jacquard_fabric`, `fabric_leather_02`, `japanese_cedar_planks` — https://polyhaven.com/textures | CC0 |
| living.glb, living-lite.glb, living-probe.hdr | `ClassicConsole_01`, `ceramic_vase_01`, `brass_vase_01`, `standing_picture_frame_01`, `sofa_02`, `throw_pillows_01`, `modern_coffee_table_01`, `side_table_01`, `calathea_orbifolia_01`, `planter_pot_clay` — https://polyhaven.com/models | CC0 |

`reflection.webp`: what the home page's drawn mirror reflects, a blurred crop of `public/catalog/bois-standin-1.jpg` (same licence as that picture, `docs/shop-setup.md`).
