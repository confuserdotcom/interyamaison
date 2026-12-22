import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { unzipSync } from "three/examples/jsm/libs/fflate.module.js";
import { fromQuery } from "@/lib/mirror";
import { SEED_PRODUCTS } from "@/lib/shop/seed";
import { studioQuery } from "@/lib/shop/pricing";
import { toGlb } from "./glb";
import { arModel, linear } from "./mesh";
import { AR_VERSION, NO_AR, arFile, arWallOn, arWay, fallbackOf, quickLookHref, sceneViewerIntent } from "./open";
import { toUsda, toUsdz } from "./usdz";

const GALAXY_A = "Mozilla/5.0 (Linux; Android 14; SM-A256B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const SAMSUNG_INTERNET = "Mozilla/5.0 (Linux; Android 13; SAMSUNG SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/35.0 Chrome/128.0 VR Safari/537.36 Android";

describe("arWallOn", () => {
  it("is off unless the deployment says on, exactly", () => {
    expect(arWallOn(undefined)).toBe(false);
    expect(arWallOn("")).toBe(false);
    expect(arWallOn("1")).toBe(false);
    expect(arWallOn("off")).toBe(false);
    expect(arWallOn("on")).toBe(true);
  });
});

describe("arWay", () => {
  it("opens Scene Viewer on an Android phone, in Chrome or Samsung Internet", () => {
    expect(arWay(GALAXY_A, false)).toBe("scene-viewer");
    expect(arWay(SAMSUNG_INTERNET, false)).toBe("scene-viewer");
  });
  it("opens Quick Look where the browser takes <a rel=ar>, whatever it calls itself", () => {
    expect(arWay(IPHONE, true)).toBe("quick-look");
    // an iPad asks for the desktop site and says Macintosh
    expect(arWay(MAC, true)).toBe("quick-look");
  });
  it("offers nothing on a computer, a headset, or an iPhone browser without Quick Look", () => {
    expect(arWay(MAC, false)).toBeNull();
    expect(arWay(QUEST, false)).toBeNull();
    expect(arWay(IPHONE, false)).toBeNull();
  });
});

describe("the links", () => {
  const file = `https://interya.ma${arFile("s=round&w=80&h=80&f=brass", "glb")}`;
  it("asks for the chosen mirror's file, versioned", () => {
    expect(file).toBe(`https://interya.ma/ar/mirror.glb?s=round&w=80&h=80&f=brass&v=${AR_VERSION}`);
  });
  it("builds Scene Viewer's intent: AR first, real size, on the wall, back to the page without AR", () => {
    const url = sceneViewerIntent({ file, title: "Miroir rond & laiton", fallback: fallbackOf("https://interya.ma/fr/produit/rond#avis"), wall: true });
    expect(url.startsWith("intent://arvr.google.com/scene-viewer/1.2?")).toBe(true);
    expect(url).toContain(`file=${encodeURIComponent(file)}`);
    expect(url).toContain("mode=ar_preferred");
    expect(url).toContain("resizable=false");
    expect(url).toContain("enable_vertical_placement=true");
    // the title's & cannot break the query
    expect(url).toContain("title=Miroir%20rond%20%26%20laiton");
    expect(url).toContain(`S.browser_fallback_url=${encodeURIComponent(`https://interya.ma/fr/produit/rond#${NO_AR}`)};`);
    expect(url.endsWith("#Intent;scheme=https;package=com.google.ar.core;action=android.intent.action.VIEW;" + `S.browser_fallback_url=${encodeURIComponent(`https://interya.ma/fr/produit/rond#${NO_AR}`)};end;`)).toBe(true);
  });
  it("puts a floor mirror on the floor", () => {
    expect(sceneViewerIntent({ file, title: "x", fallback: "https://interya.ma/", wall: false })).not.toContain("vertical");
  });
  it("keeps Quick Look at real size", () => {
    expect(quickLookHref("/ar/mirror.usdz?w=80")).toBe("/ar/mirror.usdz?w=80#allowsContentScaling=0");
  });
});

const mirrors = SEED_PRODUCTS.filter((p) => p.config?.type === "mirror");
const specOf = (q: string) => fromQuery(new URLSearchParams(q));
const box = (parts: ReturnType<typeof arModel>["parts"]) => {
  const b = new THREE.Box3();
  for (const p of parts) { p.geometry.computeBoundingBox(); b.union(p.geometry.boundingBox!); }
  return b;
};

describe("the mirror in a file", () => {
  it("is the product's real size, in metres, its back on the wall", () => {
    const { parts, placement } = arModel(specOf("s=round&w=80&h=80&f=brass&t=regular"));
    expect(placement).toBe("wall");
    const b = box(parts);
    // the glass is 80 cm across; the brass moulding adds its width each side
    const w = b.max.x - b.min.x;
    expect(w).toBeGreaterThan(0.8);
    expect(w).toBeLessThan(0.8 + 2 * 0.03);
    expect(b.min.z).toBeGreaterThanOrEqual(-1e-6);
    expect(b.max.z).toBeLessThan(0.05);
    expect(Math.abs(b.min.y + b.max.y)).toBeLessThan(1e-3); // centred
  });
  it("stands a floor mirror on its foot, leaning on the wall behind", () => {
    const { parts, placement } = arModel(specOf("r=bedroom&s=wavy&w=70&h=170&m=floor&f=oak"));
    expect(placement).toBe("floor");
    const b = box(parts);
    expect(b.min.y).toBeGreaterThan(-0.01);
    expect(b.max.y).toBeGreaterThan(1.65);
    expect(b.min.z).toBeGreaterThan(-0.02);
  });
  it("wears the wood scan on a wood frame and a silvered metal on the glass", () => {
    const { parts } = arModel(specOf("s=rect&w=60&h=90&f=oak"));
    expect(parts.find((p) => p.name === "frame")?.look.map).toBe("oak-color");
    expect(parts.find((p) => p.name === "glass")?.look).toMatchObject({ metalness: 1, roughness: 0.02 });
  });
  it("turns sRGB into linear light", () => {
    expect(linear("#ffffff")).toEqual([1, 1, 1]);
    expect(linear("#000000")).toEqual([0, 0, 0]);
    expect(linear("#808080")[0]).toBeCloseTo(0.2159, 3);
  });
});

describe("GLB", () => {
  it.each(mirrors.map((p) => [p.slug, p] as const))("%s reads back in three at its size, within the lite budget", async (_slug, p) => {
    const q = studioQuery(p, p.variants[0].id)!;
    const { parts } = arModel(specOf(q));
    // a stand-in scan, so the texture path is written too
    const glb = toGlb(parts, { "oak-color": JPEG, "oak-normal": JPEG, "walnut-color": JPEG, "walnut-normal": JPEG, "brushed-normal": JPEG });
    // the studio's lite room set budget (scripts/rooms/budget.mjs), before any scan: a phone on 4G opens it in a breath
    expect(glb.byteLength).toBeLessThan(1.5e6);
    const dv = new DataView(glb.buffer, glb.byteOffset);
    expect(dv.getUint32(0, true)).toBe(0x46546c67);
    expect(dv.getUint32(8, true)).toBe(glb.byteLength);
    const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + dv.getUint32(12, true))));
    expect(json.asset.version).toBe("2.0");
    for (const a of json.accessors) expect(a.count).toBeGreaterThan(0);
    // three parses it: geometry only (the stand-in scan is not a real picture)
    const noImages = { ...json, images: undefined, textures: undefined, samplers: undefined, materials: json.materials.map((m: { pbrMetallicRoughness: object; normalTexture?: object }) => ({ ...m, normalTexture: undefined, pbrMetallicRoughness: { ...m.pbrMetallicRoughness, baseColorTexture: undefined } })) };
    const bin = glb.subarray(20 + dv.getUint32(12, true) + 8);
    const gltf = await new GLTFLoader().parseAsync(rebuild(noImages, bin), "");
    const b = new THREE.Box3().setFromObject(gltf.scene);
    const spec = specOf(q);
    expect(b.max.x - b.min.x).toBeGreaterThan(spec.width / 100 - 0.01);
    expect(b.max.y - b.min.y).toBeGreaterThan(Math.min(spec.height, spec.width) / 100 - 0.01);
  });
});

describe("USDZ", () => {
  const { parts, placement } = arModel(specOf("s=rect&w=60&h=90&f=oak&b=1"));
  const usdz = toUsdz(parts, placement, { "oak-color": JPEG, "oak-normal": JPEG });
  it("holds the layer first and the scans it uses", () => {
    expect(Object.keys(unzipSync(usdz))).toEqual(["model.usda", "textures/oak-color.jpg", "textures/oak-normal.jpg"]);
  });
  it("starts every file's data on a 64-byte boundary, uncompressed", () => {
    const dv = new DataView(usdz.buffer, usdz.byteOffset);
    let at = 0, n = 0;
    while (dv.getUint32(at, true) === 0x04034b50) {
      expect(dv.getUint16(at + 8, true)).toBe(0); // stored
      const size = dv.getUint32(at + 18, true), name = dv.getUint16(at + 26, true), extra = dv.getUint16(at + 28, true);
      const data = at + 30 + name + extra;
      expect(data % 64).toBe(0);
      at = data + size;
      n++;
    }
    expect(n).toBe(3);
  });
  it("anchors to a wall, in metres, Y up, with a preview surface per finish", () => {
    const usda = toUsda(parts, placement, { "oak-color": JPEG });
    expect(usda).toContain('token preliminary:planeAnchoring:alignment = "vertical"');
    expect(usda).toContain("metersPerUnit = 1");
    expect(usda).toContain('upAxis = "Y"');
    expect(usda).toContain('asset inputs:file = @textures/oak-color.jpg@');
    // the normal scan was not given: the frame wears the colour scan alone, no dangling file
    expect(usda).not.toContain("oak-normal");
    expect(usda.match(/def Material/g)?.length).toBe(new Set(parts.map((p) => p.look.name)).size);
    // the same mirror is the same bytes: a cache can keep it
    expect(toUsdz(parts, placement, {})).toEqual(toUsdz(parts, placement, {}));
  });
  it("puts a floor mirror on the floor", () => {
    const floor = arModel(specOf("r=bedroom&s=wavy&w=70&h=170&m=floor&f=oak"));
    expect(toUsda(floor.parts, floor.placement)).toContain('alignment = "horizontal"');
  });
});

/** a few bytes that stand in for a JPEG: the writers carry scans, they never read them */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

function rebuild(json: object, bin: Uint8Array): ArrayBuffer {
  const j = new TextEncoder().encode(JSON.stringify(json));
  const jl = Math.ceil(j.length / 4) * 4, bl = Math.ceil(bin.length / 4) * 4;
  const out = new Uint8Array(12 + 8 + jl + 8 + bl);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, 0x4e4f534a, true);
  out.fill(0x20, 20, 20 + jl); out.set(j, 20);
  dv.setUint32(20 + jl, bl, true); dv.setUint32(24 + jl, 0x004e4942, true); out.set(bin, 28 + jl);
  return out.buffer;
}
