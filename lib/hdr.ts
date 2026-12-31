import { DataUtils } from "three";

/**
 * A photo of light (.hdr, "Radiance RGBE") as the graphics card takes it: four half-precision
 * numbers a pixel. The same result as three's HDRLoader (a test compares them) in a fraction of the
 * time: three works out every number of every pixel, 400,000 a photo, while a photo holds only a few
 * thousand different ones. Each is worked out the first time it is met.
 */
export function decodeHdr(file: Uint8Array): { width: number; height: number; data: Uint16Array<ArrayBuffer> } {
  // the header: lines of text, the last one giving the size
  let pos = 0, size: RegExpExecArray | null = null, format = false;
  while (!size) {
    const end = file.indexOf(10, pos);
    if (end < 0 || end - pos > 1024) throw new Error("not an .hdr file");
    const line = String.fromCharCode(...file.subarray(pos, end));
    if (pos === 0 && !line.startsWith("#?")) throw new Error("not an .hdr file");
    format ||= /^\s*FORMAT=32-bit_rle_rgbe\s*$/.test(line);
    size = /^\s*-Y\s+(\d+)\s+\+X\s+(\d+)\s*$/.exec(line);
    pos = end + 1;
  }
  const height = +size[1], width = +size[2];
  if (!format || width < 8 || width > 0x7fff) throw new Error("an .hdr file of another kind");
  const data = new Uint16Array(width * height * 4).fill(DataUtils.toHalfFloat(1)), row = new Uint8Array(width * 4);
  /** by exponent, then by value */
  const known: (Uint16Array | undefined)[] = [];
  const valuesOf = (e: number) => {
    const scale = 2 ** (e - 128) / 255;
    return Uint16Array.from({ length: 256 }, (_, v) => DataUtils.toHalfFloat(Math.min(v * scale, 65504)));
  };
  for (let y = 0, out = 0; y < height; y++) {
    if (file[pos] !== 2 || file[pos + 1] !== 2 || ((file[pos + 2] << 8) | file[pos + 3]) !== width) throw new Error("broken .hdr row");
    pos += 4;
    // all the reds, then the greens, the blues and the exponents, each in runs
    for (let at = 0; at < row.length; ) {
      const n = file[pos++], same = n > 128, count = same ? n - 128 : n;
      if (!count || at + count > row.length || pos >= file.length) throw new Error("broken .hdr row");
      if (same) row.fill(file[pos++], at, at + count);
      else { row.set(file.subarray(pos, pos + count), at); pos += count; }
      at += count;
    }
    for (let x = 0; x < width; x++, out += 4) {
      const e = row[x + 3 * width], v = known[e] ??= valuesOf(e);
      data[out] = v[row[x]]; data[out + 1] = v[row[x + width]]; data[out + 2] = v[row[x + 2 * width]];
    }
  }
  return { width, height, data };
}
