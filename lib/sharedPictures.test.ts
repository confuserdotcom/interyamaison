import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { sharePictures, sharing } from "./sharedPictures";

describe("sharing", () => {
  it("a copy keeps its own repeat and does not mark the pixels as changed", () => {
    const t = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    t.needsUpdate = true;
    const sent = t.source.version, c = sharing(t);
    c.repeat.set(3, 2);
    expect(c.source).toBe(t.source);
    expect(t.source.version).toBe(sent);
    expect(c.version).toBeGreaterThan(0); // else three would not bind it
    expect(t.repeat.x).toBe(1);
  });
});

describe("sharePictures", () => {
  const file = (pictures: string[]) => {
    const decode = vi.fn(async (i: number) => { const t = new THREE.Texture({ picture: pictures[i] } as unknown as HTMLImageElement); t.needsUpdate = true; return t; });
    const parser = { json: { images: pictures.map((_, i) => ({ bufferView: i, mimeType: "image/webp" })) }, getDependency: async (_: string, i: number) => new TextEncoder().encode(pictures[i]).buffer, loadImageSource: decode };
    sharePictures({ register(f: (p: unknown) => void) { f(parser); return this; } } as never);
    return { get: (i: number) => (parser.loadImageSource as unknown as (i: number, l: null) => Promise<THREE.Texture>)(i, null), decode };
  };
  it("the same bytes in two files are decoded once and share their pixels, not their settings", async () => {
    const a = file(["oak", "linen"]), b = file(["brass", "oak"]);
    const one = await a.get(0), version = one.source.version, two = await b.get(1);
    expect(b.decode).not.toHaveBeenCalled();
    expect(two).not.toBe(one);
    expect(two.source).toBe(one.source);
    expect(one.source.version).toBe(version);
    expect(two.version).toBeGreaterThan(0);
    expect((await b.get(0)).source).not.toBe(one.source);
  });
  it("two asked for at the same moment are decoded once; one that fails is asked for again", async () => {
    const a = file(["wool"]), b = file(["wool"]);
    const [x, y] = await Promise.all([a.get(0), b.get(0)]);
    expect(x.source).toBe(y.source);
    const c = file(["cork"]);
    c.decode.mockRejectedValueOnce(new Error("no"));
    await expect(c.get(0)).rejects.toThrow("no");
    expect(await c.get(0)).toBeInstanceOf(THREE.Texture);
  });
});
