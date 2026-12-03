#!/bin/sh
# Rebuilds public/materials from the CC0 sources listed in public/materials/LICENSES.md.
# Usage: scripts/materials.sh <folder with the downloaded files>
# Needs cwebp and ffmpeg. Maps go to 1024 px WebP; the studio light to a 512 x 256 .hdr.
set -e
src="$1"; out="$(dirname "$0")/../public/materials"
mkdir -p "$out"
w() { cwebp -quiet -q "$3" -resize 1024 1024 "$src/$1" -o "$out/$2.webp"; }
w oak_veneer_01_Diffuse.jpg oak-color 80
w oak_veneer_01_Rough.jpg oak-rough 70
w oak_veneer_01_nor_gl.jpg oak-normal 88
w walnut_veneer_Diffuse.jpg walnut-color 80
w walnut_veneer_Rough.jpg walnut-rough 70
w walnut_veneer_nor_gl.jpg walnut-normal 88
w metal/Metal009_1K-JPG_Roughness.jpg brushed-rough 70
w metal/Metal009_1K-JPG_NormalGL.jpg brushed-normal 88
# the room's shell: five floors and the walls' plaster
w herringbone_parquet_diff.jpg floor-herringbone-color 80
w herringbone_parquet_rough.jpg floor-herringbone-rough 70
w herringbone_parquet_nor_gl.jpg floor-herringbone-normal 88
w wood_floor_diff.jpg floor-oak-color 80
w wood_floor_rough.jpg floor-oak-rough 70
w wood_floor_nor_gl.jpg floor-oak-normal 88
for a in Terrazzo013:terrazzo Travertine009:travertine Concrete034:concrete; do
  id=${a%%:*}; n=${a##*:}
  w "$id/${id}_1K-JPG_Color.jpg" "floor-$n-color" 80
  w "$id/${id}_1K-JPG_Roughness.jpg" "floor-$n-rough" 70
  w "$id/${id}_1K-JPG_NormalGL.jpg" "floor-$n-normal" 88
done
for n in herringbone oak terrazzo travertine concrete; do cwebp -quiet -q 70 -resize 64 64 "$out/floor-$n-color.webp" -o "$out/floor-$n-swatch.webp"; done
w plastered_wall_04_rough.jpg plaster-rough 70
w plastered_wall_04_nor_gl.jpg plaster-normal 88
ffmpeg -v error -y -i "$src/brown_photostudio_02_1k.hdr" -vf scale=512:256 "$out/studio.hdr"
# the Riad's carved cedar: the cedar scan as recoloured by scripts/rooms/proc.py, and its carving
# normal (drawn there); run a room build first (blender ... build.py -- living-riad)
r="$(dirname "$0")/rooms"
cwebp -quiet -q 80 -resize 512 512 "$r/out/tex/cedar-carved-color.png" -o "$out/cedar-color.webp"
cwebp -quiet -q 70 -resize 512 512 "$r/.cache/tex/japanese_cedar_planks/rough.jpg" -o "$out/cedar-rough.webp"
cwebp -quiet -q 90 -resize 512 512 "$r/out/tex/cedar-carving-normal.png" -o "$out/cedar-normal.webp"
