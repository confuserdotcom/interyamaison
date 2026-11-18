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
ffmpeg -v error -y -i "$src/brown_photostudio_02_1k.hdr" -vf scale=512:256 "$out/studio.hdr"
