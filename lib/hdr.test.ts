import { readFileSync } from "node:fs";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { describe, expect, it } from "vitest";
import { decodeHdr } from "./hdr";

describe("decodeHdr", () => {
  for (const f of ["public/materials/studio.hdr", "public/rooms/bedroom-probe.hdr"]) it(`reads ${f} as three does`, () => {
    const file = new Uint8Array(readFileSync(f)), mine = decodeHdr(file), three = new HDRLoader().parse(file.buffer);
    expect([mine.width, mine.height]).toEqual([three.width, three.height]);
    expect(Buffer.compare(Buffer.from(mine.data.buffer), Buffer.from((three.data as Uint16Array).buffer))).toBe(0);
  });
  it("refuses what is not one, and a file cut short", () => {
    expect(() => decodeHdr(new TextEncoder().encode("<html>\nnot found\n"))).toThrow();
    expect(() => decodeHdr(new Uint8Array(readFileSync("public/materials/studio.hdr")).subarray(0, 5000))).toThrow();
  });
});
