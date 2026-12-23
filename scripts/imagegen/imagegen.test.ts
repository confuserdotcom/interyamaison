import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { checkAsk, generate, GenError, plan, type Backend } from "./engine.mjs";
import { chain, settings } from "./config.mjs";
import { comfyBackend, comfyClient, fitRef } from "./comfy.mjs";
import { applyMask, convexHull, cutout, cutoutBy, cutoutGraph, edgeOnly, fillHull, fillMask, frameMask, glowMask } from "./cutout.mjs";
import { alreadyCut, catalogueSizes, Shoot, visibleSize } from "./batch.mjs";
import { describe as describeFile, showsOf } from "./deliver.mjs";
import { hex, metal, refinish } from "./finish.mjs";
import { readReport } from "./review.mjs";
import { compare, placeWorkflow } from "./ui.mjs";
import { wallPage } from "./wallpick.mjs";
import { boxFor, parseSize, quadFor } from "./sizing.mjs";
import { homography, invert, isConvex, onWall, project, wallSize, warp } from "./perspective.mjs";
import { FLUX_STEPS, GRAPHS, qwenCanvas } from "./graphs.mjs";
import { driftOf, place, placePrompt } from "./place.mjs";
import { makeServer } from "./server.mjs";

const png = { bytes: new Uint8Array([1, 2, 3]), mime: "image/png" };
const realPng = async (w = 40, h = 30) => ({ bytes: new Uint8Array(await sharp({ create: { width: w, height: h, channels: 3, background: "#888" } }).png().toBuffer()), mime: "image/png" });
const ask = { prompt: "put the mirror on the wall", refs: [png], aspect: "4:5" as const };

type B = Backend;
const backend = (id: "local" | "gemini", o: { up?: boolean; fail?: Error; calls?: string[] } = {}): B => ({
  id,
  model: `${id}-model`,
  ready: async () => (o.up === false ? { ok: false, why: "down" } : { ok: true }),
  edit: async () => {
    o.calls?.push(id);
    if (o.fail) throw o.fail;
    return { bytes: new Uint8Array([9]), mime: "image/png" };
  },
});

describe("checkAsk", () => {
  it("accepts a good request and defaults the aspect", () => {
    expect(checkAsk({ prompt: " hi ", refs: [png] })).toMatchObject({ prompt: "hi", aspect: "4:5" });
  });
  it.each([
    [{ refs: [png] }, "prompt is required"],
    [{ prompt: "x", refs: [] }, "at least one"],
    [{ prompt: "x", refs: [png, png, png, png] }, "at most 3"],
    [{ prompt: "x", refs: [{ ...png, mime: "image/gif" }] }, "unsupported"],
    [{ prompt: "x", refs: [png], aspect: "5:4" }, "aspect"],
    [{ prompt: "x", refs: [png], seed: -1 }, "seed"],
    [{ prompt: "x".repeat(4001), refs: [png] }, "longer"],
  ])("refuses %j", (a, msg) => {
    expect(() => checkAsk(a)).toThrow(msg);
  });
});

describe("plan and chain", () => {
  const all = [backend("local"), backend("gemini")];
  it("auto tries the GPU first, then Gemini", () => {
    expect(plan("auto", all).map((b: B) => b.id)).toEqual(["local", "gemini"]);
    expect(plan("local", all).map((b: B) => b.id)).toEqual(["local"]);
  });
  it("a request can narrow the configured mode but never widen it", () => {
    const auto = settings({});
    expect(chain(auto, all, "gemini").map((b: B) => b.id)).toEqual(["gemini"]);
    const localOnly = settings({ IMAGEGEN_BACKEND: "local" });
    expect(chain(localOnly, all, "gemini").map((b: B) => b.id)).toEqual(["local"]);
    expect(chain(localOnly, all, "auto").map((b: B) => b.id)).toEqual(["local"]);
  });
  it("refuses an unknown mode in the environment", () => {
    expect(() => settings({ IMAGEGEN_BACKEND: "cloud" })).toThrow("IMAGEGEN_BACKEND");
  });
});

describe("generate: fallback", () => {
  it("uses the GPU when it is up", async () => {
    const r = await generate(ask, [backend("local"), backend("gemini")]);
    expect(r).toMatchObject({ backend: "local", skipped: [] });
  });
  it("goes to Gemini when ComfyUI is not running, and says so", async () => {
    const r = await generate(ask, [backend("local", { up: false }), backend("gemini")]);
    expect(r.backend).toBe("gemini");
    expect(r.skipped).toEqual(["local: down"]);
  });
  it("goes to Gemini when the local job fails (out of memory, time-out)", async () => {
    const calls: string[] = [];
    const r = await generate(ask, [backend("local", { calls, fail: new GenError("local", "CUDA out of memory", true) }), backend("gemini", { calls })]);
    expect(calls).toEqual(["local", "gemini"]);
    expect(r.skipped[0]).toContain("out of memory");
  });
  it("a refusal stops the chain: no credits spent to hear it twice", async () => {
    const calls: string[] = [];
    await expect(generate(ask, [backend("local", { calls, fail: new GenError("local", "refused", false) }), backend("gemini", { calls })])).rejects.toThrow("refused");
    expect(calls).toEqual(["local"]);
  });
  it("an unexpected error counts as one that another backend may not hit", async () => {
    const r = await generate(ask, [backend("local", { fail: new Error("boom") }), backend("gemini")]);
    expect(r.backend).toBe("gemini");
  });
  it("says what to do when nothing is configured or nothing is up", async () => {
    await expect(generate(ask, [])).rejects.toThrow("start ComfyUI, or set GEMINI_API_KEY");
    await expect(generate(ask, [backend("local", { up: false })])).rejects.toThrow("local: down");
  });
});

describe("comfyBackend", () => {
  function fakeComfy(history: (n: number) => unknown) {
    const seen: { path: string; body?: unknown }[] = [];
    let polls = 0;
    const f = async (url: string, init: RequestInit = {}) => {
      const path = new URL(url).pathname;
      seen.push({ path, body: typeof init.body === "string" ? JSON.parse(init.body) : undefined });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (path === "/system_stats") return json({ devices: [{ name: "cuda:0" }] });
      if (path === "/upload/image") return json({ name: "ref.png", subfolder: "" });
      if (path === "/prompt") return json({ prompt_id: "p1" });
      if (path === "/history/p1") return json({ p1: history(++polls) });
      if (path === "/view") return new Response(new Uint8Array([7, 7]), { headers: { "content-type": "image/png" } });
      if (path === "/interrupt") return json({});
      return new Response("no", { status: 404 });
    };
    return { f: f as unknown as typeof fetch, seen };
  }

  it("uploads, queues the Qwen graph at the aspect's size, waits and downloads", async () => {
    const { f, seen } = fakeComfy((n) => (n < 2 ? undefined : { status: { completed: true }, outputs: { save: { images: [{ filename: "o.png", subfolder: "imagegen", type: "output" }] } } }));
    const b = comfyBackend({ fetchImpl: f, model: "qwen-edit-2511" });
    expect(await b.ready()).toEqual({ ok: true });
    const pic = await b.edit({ ...ask, refs: [await realPng()], seed: 42 });
    expect(Array.from(pic.bytes)).toEqual([7, 7]);
    const graph = (seen.find((s) => s.path === "/prompt")!.body as { prompt: Record<string, { class_type: string; inputs: Record<string, unknown> }> }).prompt;
    // the canvas Qwen sees the 912 x 1136 reference at, not 912 x 1136 itself (qwenCanvas)
    expect(graph.latent.inputs).toMatchObject({ width: 920, height: 1144 });
    expect(graph.sample.inputs).toMatchObject({ seed: 42, steps: 4, cfg: 1 });
    expect(graph.pos.inputs.image1).toEqual(["img1", 0]);
    expect(graph.img1.inputs.image).toBe("ref.png");
  });

  it("turns a failed graph into a retryable error with ComfyUI's reason", async () => {
    const { f } = fakeComfy(() => ({ status: { status_str: "error", messages: [["execution_error", { node_type: "KSampler", exception_message: "CUDA out of memory" }]] } }));
    await expect(comfyBackend({ fetchImpl: f, model: "qwen-edit-2511" }).edit({ ...ask, refs: [await realPng()] })).rejects.toMatchObject({ retry: true, message: expect.stringContaining("CUDA out of memory") });
  });

  it("is not ready when ComfyUI does not answer", async () => {
    const f = (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
    expect(await comfyBackend({ fetchImpl: f }).ready()).toMatchObject({ ok: false, why: expect.stringContaining("not reachable") });
  });

  it("FLUX 3 Klein is the default local model (ADR 0034), Qwen the other", () => {
    expect(settings({}).localModel).toBe("flux3-klein");
    expect(comfyBackend().model).toMatch(/FLUX 3/);
    expect(comfyBackend({ model: "qwen-edit-2511" }).model).toMatch(/Qwen/);
  });

  it("refuses an unknown local model at start, not at the first picture", () => {
    expect(() => comfyBackend({ model: "sd15" })).toThrow("unknown local model");
    expect(Object.keys(GRAPHS)).toContain("qwen-edit-2511");
  });
});

describe("place: the product's pixels survive the model", () => {
  async function scene() {
    const room = await sharp({ create: { width: 600, height: 750, channels: 3, background: "#c8bfb0" } }).jpeg().toBuffer();
    // a red square "product" with a transparent border
    const product = await sharp({ create: { width: 120, height: 120, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: await sharp({ create: { width: 80, height: 80, channels: 4, background: { r: 200, g: 20, b: 20, alpha: 1 } } }).png().toBuffer(), left: 20, top: 20 }])
      .png().toBuffer();
    return { room: { bytes: new Uint8Array(room), mime: "image/jpeg" }, product: { bytes: new Uint8Array(product), mime: "image/png" } };
  }
  // a "model" that repaints the whole picture blue: worst case for the product
  const repaint: B = { id: "local", model: "fake", ready: async () => ({ ok: true }), edit: async () => ({ bytes: new Uint8Array(await sharp({ create: { width: 912, height: 1136, channels: 3, background: "#0000ff" } }).png().toBuffer()), mime: "image/png" }) };
  const echo: B = { id: "local", model: "fake", ready: async () => ({ ok: true }), edit: async (a) => a.refs[0] };

  it("restores the product exactly and reports the drift", async () => {
    const { room, product } = await scene();
    const r = await place({ room, product, box: { x: 0.4, y: 0.3, w: 0.2 } }, [repaint]);
    const { data, info } = await sharp(Buffer.from(r.picture.bytes)).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([912, 1136]);
    const at = (x: number, y: number) => Array.from(data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3));
    // centre of the product: back to the real red, not the model's blue
    expect(at(Math.round(0.4 * 912 + 91), Math.round(0.3 * 1136 + 91))).toEqual([200, 20, 20]);
    // the room keeps the model's work
    expect(at(10, 10)).toEqual([0, 0, 255]);
    expect(r.drift).toBeGreaterThan(0.3);
    expect(r.driftWarn).toBe(true);
  });

  it("a model that leaves the product alone has no drift", async () => {
    const { room, product } = await scene();
    const r = await place({ room, product, box: { x: 0.1, y: 0.1, w: 0.3 } }, [echo]);
    expect(r.drift).toBe(0);
    expect(r.driftWarn).toBe(false);
  });

  it("shows the model the whole product (look) while locking only part of it", async () => {
    const { room, product } = await scene();
    const look = { bytes: new Uint8Array(await sharp({ create: { width: 50, height: 50, channels: 3, background: "#00ff00" } }).png().toBuffer()), mime: "image/png" };
    const seen: Uint8Array[] = [];
    const spy: B = { ...echo, edit: async (a) => { seen.push(a.refs[1].bytes); return a.refs[0]; } };
    await place({ room, product, look, box: { x: 0.1, y: 0.1, w: 0.3 } }, [spy]);
    const { data } = await sharp(Buffer.from(seen[0])).raw().toBuffer({ resolveWithObject: true });
    expect(Array.from(data.subarray(0, 3))).toEqual([0, 255, 0]);
  });

  it("refuses a product without transparency and a box that does not fit", async () => {
    const { room, product } = await scene();
    await expect(place({ room, product: room, box: { x: 0, y: 0, w: 0.2 } }, [echo])).rejects.toThrow("transparent");
    await expect(place({ room, product, box: { x: 0.9, y: 0.9, w: 0.5 } }, [echo])).rejects.toThrow("does not fit");
  });

  it("driftOf ignores everything outside the product", async () => {
    const a = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#000000" } }).png().toBuffer();
    const b = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#ffffff" } }).png().toBuffer();
    const none = await sharp({ create: { width: 4, height: 4, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const all = await sharp({ create: { width: 4, height: 4, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } } }).png().toBuffer();
    expect(await driftOf(a, b, none)).toBe(0);
    expect(await driftOf(a, b, all)).toBe(1);
  });
});

describe("server", () => {
  async function start(env: Record<string, string>, all: B[]) {
    const srv = makeServer(settings(env), all);
    await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
    const port = (srv.address() as { port: number }).port;
    return { url: `http://127.0.0.1:${port}`, close: () => new Promise((r) => srv.close(r)) };
  }
  const body = JSON.stringify({ prompt: "x", refs: [{ mime: "image/png", data: "AQID" }] });

  it("answers an edit with the backend used and the fallback reason", async () => {
    const s = await start({}, [backend("local", { up: false }), backend("gemini")]);
    const r = await fetch(`${s.url}/v1/edit`, { method: "POST", body });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ backend: "gemini", skipped: ["local: down"], image: { mime: "image/png", data: "CQ==" } });
    await s.close();
  });

  it("400 on a bad request, 503 when no backend is up", async () => {
    const s = await start({}, [backend("local", { up: false })]);
    expect((await fetch(`${s.url}/v1/edit`, { method: "POST", body: "{}" })).status).toBe(400);
    expect((await fetch(`${s.url}/v1/edit`, { method: "POST", body })).status).toBe(503);
    await s.close();
  });

  it("checks the token when one is set, and needs one to listen on the network", async () => {
    expect(() => makeServer(settings({ IMAGEGEN_HOST: "0.0.0.0" }), [])).toThrow("IMAGEGEN_TOKEN");
    const s = await start({ IMAGEGEN_TOKEN: "s3cret" }, [backend("local")]);
    expect((await fetch(`${s.url}/health`)).status).toBe(401);
    const ok = await fetch(`${s.url}/health`, { headers: { Authorization: "Bearer s3cret" } });
    expect(await ok.json()).toMatchObject({ mode: "auto", backends: { local: { ok: true } } });
    await s.close();
  });
});

describe("cutout", () => {
  // a 200x100 photo: grey background, a red block in the middle (the "product")
  async function photo() {
    const red = await sharp({ create: { width: 60, height: 40, channels: 3, background: "#c81414" } }).png().toBuffer();
    return sharp({ create: { width: 200, height: 100, channels: 3, background: "#808080" } }).composite([{ input: red, left: 70, top: 30 }]).png().toBuffer();
  }
  async function maskOf() {
    const white = await sharp({ create: { width: 60, height: 40, channels: 3, background: "#ffffff" } }).png().toBuffer();
    return sharp({ create: { width: 200, height: 100, channels: 3, background: "#000000" } }).composite([{ input: white, left: 70, top: 30 }]).png().toBuffer();
  }

  it("keeps the camera's pixels, makes the rest transparent, trims with a margin", async () => {
    const r = await applyMask(await photo(), await maskOf(), 10);
    const { data, info } = await sharp(Buffer.from(r.picture.bytes)).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height, info.channels]).toEqual([80, 60, 4]);
    const px = (x: number, y: number) => Array.from(data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4));
    expect(px(40, 30)).toEqual([200, 20, 20, 255]);
    expect(px(2, 2)[3]).toBe(0);
    expect(r.coverage).toBeCloseTo(0.12, 2);
  });

  it("says so when the remover found no product", async () => {
    const black = await sharp({ create: { width: 200, height: 100, channels: 3, background: "#000000" } }).png().toBuffer();
    await expect(applyMask(await photo(), black)).rejects.toThrow("no product found");
  });

  it("asks ComfyUI for the mask only, with the MIT BiRefNet model", async () => {
    expect(cutoutGraph("a.png")).toMatchObject({ model: { inputs: { bg_removal_name: "birefnet.safetensors" } }, mask: { class_type: "RemoveBackground" }, img: { inputs: { image: "a.png" } } });
    const mask = await maskOf();
    const fake = { ...comfyClient(), ready: async () => ({ ok: true }), upload: async () => "x.png", run: async () => ({ bytes: new Uint8Array(mask), mime: "image/png" }) };
    const r = await cutout({ bytes: new Uint8Array(await photo()), mime: "image/png" }, fake);
    expect(r.coverage).toBeGreaterThan(0.1);
  });

  it("names uploads after their content, so ComfyUI stores a repeated picture once", async () => {
    const names: string[] = [];
    const f = (async (_u: string, init: RequestInit) => {
      names.push(((init.body as FormData).get("image") as File).name);
      return new Response(JSON.stringify({ name: "n.png", subfolder: "" }));
    }) as unknown as typeof fetch;
    const c = comfyClient({ fetchImpl: f });
    await c.upload(png);
    await c.upload(png);
    await c.upload({ ...png, bytes: new Uint8Array([4]) });
    expect(names[0]).toBe(names[1]);
    expect(names[2]).not.toBe(names[0]);
    expect(names[0]).toMatch(/^imagegen-[0-9a-f]{24}\.png$/);
  });
});

describe("sizing: true to size", () => {
  it("reads sizes.csv codes", () => {
    expect(parseSize("60x90")).toEqual({ wCm: 60, hCm: 90 });
    expect(parseSize("60")).toEqual({ wCm: 60, hCm: null });
    expect(parseSize(" 80 × 120 ")).toEqual({ wCm: 80, hCm: 120 });
    expect(() => parseSize("grand")).toThrow("neither");
  });

  // a 2000 x 1125 photo whose width shows 250 cm of wall: 8 px per cm
  const room = { widthCm: 250, hang: [0.5, 0.3] as [number, number] };

  it("a 60 cm mirror is 60 cm whatever the output's shape", () => {
    const wide = boxFor(room, 2000, 1125, "16:9", 60, 500, 500);
    expect(wide.w * 2000).toBeCloseTo(480, -1); // 60 cm x 8 px, give or take the rounding
    // 4:5 keeps a 900 px wide slice of the photo: the mirror is the same 480 px of it
    const tall = boxFor(room, 2000, 1125, "4:5", 60, 500, 500);
    expect(tall.w * 900).toBeCloseTo(480, -1);
    // centred where it hangs
    expect(tall.x + tall.w / 2).toBeCloseTo(0.5, 2);
  });

  it("a larger size is larger by exactly its ratio", () => {
    // a 2:3 piece needs room below its centre: hang it lower than the mirror
    const low = { ...room, hang: [0.5, 0.5] as [number, number] };
    const a = boxFor(low, 2000, 1125, "16:9", 60, 400, 600);
    const b = boxFor(low, 2000, 1125, "16:9", 80, 400, 600);
    expect(b.w / a.w).toBeCloseTo(80 / 60, 3);
  });

  it("refuses a piece that would leave the picture", () => {
    expect(() => boxFor(room, 2000, 1125, "4:5", 160, 400, 600)).toThrow("does not fit");
  });
});

describe("batch inputs", () => {
  it("knows the catalogue's sizes, so a typo is caught before the GPU starts", () => {
    const set = catalogueSizes('\ufeffproduct,size (fr),price (DH),size code\nmiroir-rond-led,Ø 60 cm,1490,60\nsable,"60 × 90 cm",1890,60x90\n');
    expect(set.has("miroir-rond-led|60")).toBe(true);
    expect(set.has("sable|60x90")).toBe(true);
    expect(set.has("sable|60")).toBe(false);
  });

  it("checks the shoot list and fills in the defaults", () => {
    const ok = Shoot.parse({ out: "x", rooms: { bain: { photo: "b.png", widthCm: 250, hang: [0.5, 0.3] } }, shots: [{ product: "p", size: "60", photo: "p.jpg", rooms: ["bain"], what: "mirror" }] });
    expect(ok).toMatchObject({ aspect: "4:5", variants: 2, shots: [{ lock: "whole" }] });
    expect(() => Shoot.parse({ ...ok, aspect: "5:4" })).toThrow();
    expect(() => Shoot.parse({ ...ok, variants: 50 })).toThrow();
  });

  it("edgeOnly keeps the frame and opens the glass", async () => {
    // a 200 px opaque disc
    const disc = await sharp(Buffer.from('<svg width="200" height="200"><circle cx="100" cy="100" r="100" fill="#c0c0c0"/></svg>')).png().toBuffer();
    const ring = await edgeOnly({ bytes: new Uint8Array(disc), mime: "image/png" }, 0.05);
    const a = await sharp(Buffer.from(ring.bytes)).extractChannel(3).raw().toBuffer();
    expect(a[100 * 200 + 100]).toBe(0); // centre: glass, open
    expect(a[100 * 200 + 3]).toBeGreaterThan(200); // just inside the edge: frame, kept
  });
});

describe("review", () => {
  it("reads the batch's report, quotes and commas included", () => {
    const rows = readReport('"product","file","drift","folder"\n"sable","a, b.png","0.05","ready"\n"x","say ""hi"".png","","failed: no"\n');
    expect(rows).toEqual([
      { product: "sable", file: "a, b.png", drift: "0.05", folder: "ready" },
      { product: "x", file: 'say "hi".png', drift: "", folder: "failed: no" },
    ]);
  });
});

describe("mirror cutouts: fill to the outline", () => {
  it("convexHull keeps the corners and drops the inside", () => {
    expect(convexHull([[0, 0], [4, 0], [4, 4], [0, 4], [2, 2], [1, 3]])).toEqual([[0, 0], [4, 0], [4, 4], [0, 4]]);
  });

  it("a frame with a gap becomes the whole mirror, glass included", async () => {
    // a 100 x 100 ring (the frame the remover found), broken on the left
    const w = 100, h = 100;
    const ring = Buffer.alloc(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - 50, y - 50);
      if (d > 40 && d < 45 && !(x < 20 && Math.abs(y - 50) < 15)) ring[y * w + x] = 255;
    }
    const filled = await fillHull(ring, w, h);
    expect(filled[50 * w + 50]).toBe(255); // the glass, inside
    expect(filled[50 * w + 8]).toBe(255); // across the gap in the frame
    expect(filled[2 * w + 2]).toBe(0); // the corner, outside the mirror
  });
});

describe("cutouts from a known shape", () => {
  const photo = async (w: number, h: number) => ({ bytes: new Uint8Array(await sharp({ create: { width: w, height: h, channels: 3, background: "#3366aa" } }).png().toBuffer()), mime: "image/png" });
  const alphaAt = async (p: { bytes: Uint8Array }, x: number, y: number) => {
    const { data, info } = await sharp(Buffer.from(p.bytes)).raw().toBuffer({ resolveWithObject: true });
    return data[(y * info.width + x) * 4 + 3];
  };

  it("ellipse: the corners go, the middle stays, with the margin around", async () => {
    const r = await cutoutBy(await photo(200, 300), { shape: "ellipse", margin: 10 });
    expect(await alphaAt(r.picture, 10 + 100, 10 + 150)).toBe(255);
    expect(await alphaAt(r.picture, 10 + 3, 10 + 3)).toBe(0);
  });

  it("capsule: round ends, straight sides", async () => {
    const r = await cutoutBy(await photo(100, 300), { shape: "capsule", margin: 0 });
    expect(await alphaAt(r.picture, 1, 150)).toBe(255); // the straight side
    expect(await alphaAt(r.picture, 2, 2)).toBe(0); // the rounded corner
  });

  it("rect: the whole crop is the product (a canvas photographed edge to edge)", async () => {
    const r = await cutoutBy(await photo(120, 160), { shape: "rect", margin: 0 });
    expect(r.coverage).toBe(1);
  });
});

describe("the answer lines up with the input (no ghost of the product)", () => {
  it("qwenCanvas is Qwen's own rounding: 4:5 is seen at 920 x 1144, 16:9 is left as it is", () => {
    expect(qwenCanvas(912, 1136)).toEqual([920, 1144]);
    expect(qwenCanvas(1360, 768)).toEqual([1360, 768]);
  });

  it("the first reference is cropped to the output's exact size, the others capped near 1 MP", async () => {
    const first = await fitRef(await realPng(2000, 1125), [912, 1136]);
    expect(await sharp(Buffer.from(first.bytes)).metadata()).toMatchObject({ width: 912, height: 1136 });
    const other = await fitRef(await realPng(1600, 1600), null);
    const m = await sharp(Buffer.from(other.bytes)).metadata();
    expect([m.width, m.height]).toEqual([1024, 1024]);
    const small = await fitRef(await realPng(300, 200), null);
    expect(await sharp(Buffer.from(small.bytes)).metadata()).toMatchObject({ width: 288, height: 192 });
  });

  it("FLUX draws on the first reference's own canvas", () => {
    const g = GRAPHS["flux3-klein"].build({ prompt: "x", images: ["a.png"], width: 912, height: 1136, seed: 1, ctx: { upsamplerSystem: "s" } });
    expect(g.sample.inputs.latent_image).toEqual(["ref", 2]);
    expect(g.ref.inputs.resolution).toBe("keep resolution");
  });
});

describe("the ComfyUI page workflow (ui.mjs)", () => {
  const { graph } = placeWorkflow("SYSTEM");
  const nodes = Object.values(graph);
  const byType = (t: string) => nodes.filter((n) => n.class_type === t);

  it("every wire ends at a node that exists", () => {
    for (const [id, n] of Object.entries(graph)) for (const [k, v] of Object.entries(n.inputs)) {
      if (Array.isArray(v)) expect(graph[v[0] as string], `${id}.${k} -> ${v[0]}`).toBeDefined();
    }
  });

  it("makes the picture as the batch does: same model files, steps, instruction and canvas", () => {
    const batch = GRAPHS["flux3-klein"].build({ prompt: "x", images: ["a.png"], width: 912, height: 1136, seed: 1, ctx: { upsamplerSystem: "s" } });
    for (const t of ["UNETLoader", "VAELoader"]) expect(byType(t)[0].inputs).toMatchObject(Object.values(batch).find((n) => n.class_type === t)!.inputs);
    expect(byType("CLIPLoader").map((n) => n.inputs.clip_name).sort()).toEqual(Object.values(batch).filter((n) => n.class_type === "CLIPLoader").map((n) => n.inputs.clip_name).sort());
    expect(byType("KSampler")[0].inputs).toMatchObject({ steps: FLUX_STEPS, cfg: 1, sampler_name: "euler", scheduler: "simple" });
    expect(byType("ReferenceMultiLatent")[0].inputs.resolution).toBe("keep resolution");
    expect(nodes.some((n) => n.class_type === "PrimitiveStringMultiline" && n.inputs.value === placePrompt("product"))).toBe(true);
    expect(byType("TextGenerateV2")).toHaveLength(1);
    expect(byType("TextGenerate")).toHaveLength(0);
  });

  it("sizes the product without its cutout's empty border, as the batch trims it", () => {
    const [trimId] = Object.entries(graph).find(([, n]) => n.class_type === "InteryaTrimToProduct")!;
    const load = graph[graph[trimId].inputs.image[0]];
    expect(load._meta.title).toMatch(/^Product/);
    // the scaled product and its mask both come from the trimmed picture
    const scaled = nodes.find((n) => n._meta.title === "Product at its width")!;
    expect(scaled.inputs.image).toEqual([trimId, 0]);
    expect(nodes.find((n) => n._meta.title === "Mask as picture")!.inputs.mask).toEqual([trimId, 1]);
  });

  it("puts the product's own pixels back last, on the model's picture", () => {
    const save = byType("SaveImage")[0];
    const final = graph[save.inputs.images[0]];
    expect(final.class_type).toBe("ImageCompositeMasked");
    expect(graph[final.inputs.destination[0]]._meta.title).toBe("What the model drew");
    expect(graph[final.inputs.source[0]]._meta.title).toBe("Product at its width");
  });

  it("compare() names what differs, and ignores the seed ComfyUI randomises", () => {
    const got = JSON.parse(JSON.stringify(graph));
    const ks = Object.keys(got).find((k) => got[k].class_type === "KSampler")!;
    got[ks].inputs.seed = 987654;
    expect(compare(graph, got)).toEqual([]);
    got[ks].inputs.steps = 4;
    expect(compare(graph, got)[0]).toContain("steps");
  });

  it("compare() matches boxes by name, so folding them into groups (renumbered \"12:5\") passes", () => {
    const folded: typeof graph = {};
    const id = (k: string) => `99:${k}`;
    for (const [k, n] of Object.entries(graph)) {
      const inputs = Object.fromEntries(Object.entries(n.inputs).map(([i, v]) => [i, Array.isArray(v) && graph[v[0] as string] ? [id(v[0] as string), v[1]] : v]));
      folded[id(k)] = { ...n, inputs };
    }
    expect(compare(graph, folded)).toEqual([]);
    // a wire moved to another box is caught
    const ks = Object.keys(folded).find((k) => folded[k].class_type === "VAEDecode")!;
    folded[ks].inputs.samples = [Object.keys(folded)[0], 0];
    expect(compare(graph, folded).join()).toContain("samples");
  });
});

describe("perspective: a product on a wall seen at an angle", () => {
  const sq: [number, number][] = [[0, 0], [100, 0], [100, 100], [0, 100]];
  const tilted: [number, number][] = [[10, 20], [90, 5], [95, 120], [5, 100]];
  const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));

  it("the homography takes each corner to its corner, and back", () => {
    const H = homography(sq, tilted);
    sq.forEach((p, i) => close(project(H, p), tilted[i]));
    const back = invert(H);
    tilted.forEach((p, i) => close(project(back, p), sq[i]));
  });

  it("refuses corners that cross or sit on a line", () => {
    expect(isConvex(tilted)).toBe(true);
    expect(isConvex([[0, 0], [100, 100], [100, 0], [0, 100]])).toBe(false);
    expect(isConvex([[0, 0], [50, 0], [100, 0], [0, 100]])).toBe(false);
    expect(() => homography(sq, [[0, 0], [0, 0], [0, 0], [0, 0]])).toThrow("quadrilateral");
  });

  it("warp onto its own outline gives the picture back", () => {
    const w = 8, h = 6, data = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) data.set([i * 5, 255 - i * 5, 7, 255], i * 4);
    const out = warp({ data, width: w, height: h }, [[0, 0], [w, 0], [w, h], [0, h]], w, h);
    expect(Array.from(out)).toEqual(Array.from(data));
  });

  it("warp keeps outside the wall transparent, and edges never darken", () => {
    // a white picture with a soft (half-transparent) border
    const w = 20, h = 20, data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([255, 255, 255, x === 0 || y === 0 || x === w - 1 || y === h - 1 ? 128 : 255], (y * w + x) * 4);
    const out = warp({ data, width: w, height: h }, [[10, 10], [50, 15], [50, 45], [10, 50]], 60, 60);
    expect(out[(2 * 60 + 2) * 4 + 3]).toBe(0);
    for (let i = 0; i < out.length; i += 4) if (out[i + 3] > 0) expect(out[i]).toBe(255);
  });

  it("wallSize finds a wall's width from its height, for a camera of known lens", () => {
    // a 300 x 250 cm wall, turned 30 degrees, 400 cm away; photographed 900 x 1100 at 65 degrees
    const W = 900, Hp = 1100, f = W / 2 / Math.tan((65 * Math.PI) / 360);
    const t = (30 * Math.PI) / 180;
    const pt = (u: number, v: number): [number, number] => {
      const X = -150 * Math.cos(t) + u * Math.cos(t), Y = -125 + v, Z = 400 + (-150 + u) * Math.sin(t);
      return [W / 2 + (f * X) / Z, Hp / 2 + (f * Y) / Z];
    };
    const corners = [pt(0, 0), pt(300, 0), pt(300, 250), pt(0, 250)];
    expect(wallSize(corners, 250, W, Hp, 65)).toEqual([300, 250]);
    // the centre of the wall, clicked in the photo, is the middle of the rectangle
    close(onWall(corners, pt(150, 125)), [0.5, 0.5]);
  });

  it("quadFor on a wall facing the camera matches boxFor", () => {
    // a 912 x 1136 photo showing 200 x 249 cm of wall, facing the camera
    const wall = { corners: [[0, 0], [1, 0], [1, 1], [0, 1]] as [number, number][], cm: [200, 249.12] as [number, number] };
    const q = quadFor({ wall, hang: [0.5, 0.4] }, 912, 1136, "4:5", 60, 600, 900);
    const b = boxFor({ widthCm: 200, hang: [0.5, 0.4] }, 912, 1136, "4:5", 60, 600, 900);
    expect(q[0][0]).toBeCloseTo(b.x * 912, 0);
    expect(q[0][1]).toBeCloseTo(b.y * 1136, 0);
    expect(q[1][0] - q[0][0]).toBeCloseTo(b.w * 912, 0);
    expect(() => quadFor({ wall, hang: [0.95, 0.4] }, 912, 1136, "4:5", 60, 600, 900)).toThrow("does not fit");
  });

  it("place bends the product onto the wall and still restores its pixels", async () => {
    const room = { bytes: new Uint8Array(await sharp({ create: { width: 912, height: 1136, channels: 3, background: "#c8bfb0" } }).png().toBuffer()), mime: "image/png" };
    const product = { bytes: new Uint8Array(await sharp({ create: { width: 100, height: 100, channels: 4, background: { r: 200, g: 20, b: 20, alpha: 1 } } }).png().toBuffer()), mime: "image/png" };
    const blue: B = { id: "local", model: "fake", ready: async () => ({ ok: true }), edit: async () => ({ bytes: new Uint8Array(await sharp({ create: { width: 912, height: 1136, channels: 3, background: "#0000ff" } }).png().toBuffer()), mime: "image/png" }) };
    const quad: [number, number][] = [[300, 300], [600, 360], [600, 640], [300, 700]];
    const r = await place({ room, product, quad }, [blue]);
    const { data, info } = await sharp(Buffer.from(r.picture.bytes)).raw().toBuffer({ resolveWithObject: true });
    const at = (x: number, y: number) => Array.from(data.subarray((y * 912 + x) * info.channels, (y * 912 + x) * info.channels + 3));
    expect(at(450, 500)).toEqual([200, 20, 20]); // inside the bent product
    expect(at(590, 320)).toEqual([0, 0, 255]); // inside its box, outside the wall's shape
    await expect(place({ room, product, quad: [[300, 300], [600, 700], [600, 300], [300, 700]] }, [blue])).rejects.toThrow("cross");
  });

  it("a shoot list room gives widthCm or wall, never both", () => {
    const shot = { product: "p", size: "60", photo: "p.jpg", rooms: ["r"], what: "mirror" };
    const wall = { corners: [[0.1, 0.1], [0.9, 0.2], [0.9, 0.8], [0.1, 0.9]], cm: [300, 200] };
    expect(() => Shoot.parse({ out: "x", rooms: { r: { photo: "r.png", wall, hang: [0.5, 0.5] } }, shots: [shot] })).not.toThrow();
    expect(() => Shoot.parse({ out: "x", rooms: { r: { photo: "r.png", wall, widthCm: 200, hang: [0.5, 0.5] } }, shots: [shot] })).toThrow("not both");
    expect(() => Shoot.parse({ out: "x", rooms: { r: { photo: "r.png", hang: [0.5, 0.5] } }, shots: [shot] })).toThrow();
    // a ceiling corner above the photo, as the wall page lets you click it; not further than its margin
    const above = { corners: [[0.005, -0.064], [0.951, 0.105], [0.951, 0.649], [0.005, 0.777]], cm: [314, 260] };
    expect(() => Shoot.parse({ out: "x", rooms: { r: { photo: "r.png", wall: above, hang: [0.42, 0.458] } }, shots: [shot] })).not.toThrow();
    expect(() => Shoot.parse({ out: "x", rooms: { r: { photo: "r.png", wall: { ...above, corners: [[0, -0.5], ...above.corners.slice(1)] }, hang: [0.5, 0.5] } }, shots: [shot] })).toThrow();
  });
});

describe("the wall page and the angled-wall workflow", () => {
  it("the page runs the batch's own maths", async () => {
    const { mkdtempSync, writeFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { tmpdir } = await import("node:os");
    const file = join(mkdtempSync(join(tmpdir(), "wall-")), "room.png");
    writeFileSync(file, await sharp({ create: { width: 4, height: 5, channels: 3, background: "#ccc" } }).png().toBuffer());
    const html = wallPage(file);
    expect(html).toContain("data:image/png;base64,");
    // the functions inlined in the page give what the batch's give
    const maths = html.slice(html.indexOf("<script>") + 8, html.indexOf("const NAME"));
    const page = new Function(`${maths}; return { wallSize, onWall };`)();
    const corners: [number, number][] = [[100, 80], [800, 200], [800, 900], [100, 1000]];
    expect(page.wallSize(corners, 250, 912, 1136, 65)).toEqual(wallSize(corners, 250, 912, 1136, 65));
    expect(page.onWall(corners, [400, 500])).toEqual(onWall(corners, [400, 500]));
    expect(() => wallPage(file.replace(".png", ".gif"))).toThrow(".png");
  });

  it("the angled-wall workflow bends the product with the extension's node and puts that back", () => {
    const { graph } = placeWorkflow("SYSTEM", { wall: true });
    for (const [id, n] of Object.entries(graph)) for (const [k, v] of Object.entries(n.inputs)) {
      if (Array.isArray(v)) expect(graph[v[0] as string], `${id}.${k} -> ${v[0]}`).toBeDefined();
    }
    const [bentId] = Object.entries(graph).find(([, n]) => n.class_type === "InteryaOnWall")!;
    expect(graph[graph[bentId].inputs.room[0]]._meta.title).toBe("Room photo");
    const final = Object.values(graph).find((n) => n._meta.title === "Product kept exact")!;
    expect(final.inputs.source).toEqual([bentId, 0]);
    expect([final.inputs.x, final.inputs.y]).toEqual([0, 0]);
    // no pixel inputs: the wall page's line and the width in cm say where and how big
    expect(Object.values(graph).some((n) => /\(px\)/.test(n._meta.title))).toBe(false);
  });
});

describe("the batch sizes the product without its border", () => {
  it("visibleSize is the trimmed size, not the file's", async () => {
    const pic = await sharp({ create: { width: 100, height: 120, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: await sharp({ create: { width: 60, height: 90, channels: 4, background: { r: 200, g: 20, b: 20, alpha: 1 } } }).png().toBuffer(), left: 20, top: 15 }])
      .png().toBuffer();
    expect(await visibleSize(new Uint8Array(pic))).toEqual({ width: 60, height: 90 });
  });
});

describe("an organic mirror cut along its brass frame", () => {
  it("keeps the whole mirror, glass and all, even where glare breaks the frame", async () => {
    // a wall shading from cool grey to warm, a brass ring with a gap (glare), glass reflecting
    // something the wall's colour
    const svg = `<svg width="300" height="400" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="w"><stop offset="0" stop-color="#c0c4c8"/><stop offset="1" stop-color="#b09c88"/></linearGradient></defs>
      <rect width="300" height="400" fill="url(#w)"/>
      <ellipse cx="150" cy="200" rx="100" ry="150" fill="#c2c4c6"/>
      <ellipse cx="150" cy="200" rx="100" ry="150" fill="none" stroke="#c8a050" stroke-width="5"/>
      <rect x="205" y="75" width="35" height="40" fill="#c2c4c6"/>
    </svg>`;
    const photo = await sharp(Buffer.from(svg)).removeAlpha().png().toBuffer();
    const mask = await sharp(await frameMask(photo)).greyscale().raw().toBuffer();
    const at = (x: number, y: number) => mask[y * 300 + x];
    expect(at(150, 200)).toBe(255); // the glass, the wall's colour, kept
    expect(at(210, 105)).toBe(255); // where glare broke the frame: still inside
    expect(at(238, 78)).toBe(0); // the glare patch outside the frame line: wall
    expect(at(20, 20)).toBe(0); // the wall
    expect(at(280, 380)).toBe(0); // the warm wall
    expect(at(150, 360)).toBe(0); // just below the frame
    // a photo without a warm frame is refused rather than cut wrong
    const grey = await sharp({ create: { width: 50, height: 50, channels: 3, background: "#aaaaaa" } }).png().toBuffer();
    await expect(frameMask(grey)).rejects.toThrow("no brass");
  });
});

describe("glowMask: a backlit mirror's outline, along its halo", () => {
  it("follows the edge, not a bright window reflected in the glass", async () => {
    // a dark ellipse of glass ringed by a bright halo, saturated near the edge as an LED's is,
    // then fading out on a mid wall; a bright window
    // reflected in the glass, striped like curtains, touching the glass's right edge
    const svg = `<svg width="400" height="300" xmlns="http://www.w3.org/2000/svg">
      <defs><radialGradient id="halo" cx="50%" cy="50%" r="50%"><stop offset="92%" stop-color="#fff"/><stop offset="100%" stop-color="#777"/></radialGradient></defs>
      <rect width="400" height="300" fill="#777"/>
      <ellipse cx="200" cy="150" rx="190" ry="140" fill="url(#halo)"/>
      <ellipse cx="200" cy="150" rx="150" ry="110" fill="#333"/>
      <rect x="250" y="120" width="96" height="60" fill="#e8e8e8"/>
      <rect x="262" y="120" width="6" height="60" fill="#b0b0b0"/><rect x="290" y="120" width="6" height="60" fill="#b0b0b0"/>
    </svg>`;
    const photo = await sharp(Buffer.from(svg)).removeAlpha().png().toBuffer();
    const mask = await sharp(await glowMask(photo)).greyscale().raw().toBuffer();
    const at = (x: number, y: number) => mask[y * 400 + x];
    expect(at(200, 150)).toBe(255); // the glass
    expect(at(330, 150)).toBe(255); // the window reflected in it, near the edge
    expect(at(60, 150)).toBe(255); // just inside the left edge (x 50)
    expect(at(42, 150)).toBe(0); // the halo just outside it
    expect(at(358, 150)).toBe(0); // the halo beside the window, outside the right edge (x 350)
    expect(at(200, 30)).toBe(0); // the halo above the top edge (y 40)
    const grey = await sharp({ create: { width: 60, height: 60, channels: 3, background: "#777777" } }).png().toBuffer();
    await expect(glowMask(grey)).rejects.toThrow("no glowing edge");
  });
});

describe("fillMask: a bare-edged mirror on a plain wall", () => {
  it("keeps the wavy outline, troughs included, and the wall reflected inside", async () => {
    // a wavy-sided mirror drawn as a thin dark line, filled with the wall's own colour (it
    // reflects the wall), on that wall; a gap in the line lets the flood in, rows close it
    const wave = (x0: number, dir: number) => Array.from({ length: 41 }, (_, i) => `${x0 + dir * 12 * Math.sin(i / 3)},${20 + i * 6}`).join(" ");
    const svg = `<svg width="200" height="280" xmlns="http://www.w3.org/2000/svg">
      <rect width="200" height="280" fill="#d8d0c4"/>
      <polygon points="${wave(50, 1)} ${wave(150, -1).split(" ").reverse().join(" ")}" fill="#d8d0c4" stroke="#222" stroke-width="2"/>
      <rect x="80" y="100" width="40" height="40" fill="#5a4a3a"/>
    </svg>`;
    const photo = await sharp(Buffer.from(svg)).removeAlpha().png().toBuffer();
    const mask = await sharp(await fillMask(photo)).greyscale().raw().toBuffer();
    const at = (x: number, y: number) => mask[y * 200 + x];
    expect(at(100, 50)).toBe(255); // glass reflecting the wall
    expect(at(100, 120)).toBe(255); // something reflected in it
    expect(at(10, 150)).toBe(0); // the wall
    // the left edge is x = 50 + 12 sin(i/3) at y = 20 + 6i: 62 at y 50 (a trough of wall reaching
    // in), 38 at y 104 (a crest of glass reaching out)
    expect(at(56, 50)).toBe(0);
    expect(at(68, 50)).toBe(255);
    expect(at(44, 104)).toBe(255);
    expect(at(32, 104)).toBe(0);
    expect(at(100, 270)).toBe(0); // under the mirror
  });
});

describe("refinish: the same frame in another finish", () => {
  it("repaints warm metal at the edge in the swatch, keeping its light, and leaves the glass", async () => {
    expect(hex("#2b2420")).toEqual([43, 36, 32]);
    expect(() => hex("black")).toThrow("#rrggbb");
    expect(metal(200, 150)).toBe(1); // brass
    expect(metal(200, 180)).toBe(0); // glass, a white wall
    // a brass ring (two shades: lit and shaded) around glass with a warm-ish curtain reflected
    // in its middle, on transparency
    const svg = `<svg width="200" height="200" xmlns="http://www.w3.org/2000/svg">
      <circle cx="100" cy="100" r="90" fill="#c8a060"/><rect x="0" y="100" width="200" height="100" fill="#a07840" mask="url(#m)"/>
      <circle cx="100" cy="100" r="84" fill="#9a9488"/><rect x="80" y="60" width="40" height="80" fill="#c0a080"/>
    </svg>`;
    const cut = await sharp(Buffer.from(svg)).ensureAlpha().png().toBuffer();
    const out = await sharp(await refinish(cut, "#2b2420")).raw().toBuffer();
    const src = await sharp(cut).ensureAlpha().raw().toBuffer();
    const px = (b: Buffer, x: number, y: number) => [...b.subarray((y * 200 + x) * 4, (y * 200 + x) * 4 + 4)];
    const frame = px(out, 100, 12);
    expect(frame[0]).toBeLessThan(70); // brass became dark
    expect(frame[3]).toBe(255);
    expect(px(out, 100, 100)).toEqual(px(src, 100, 100)); // the reflection in the middle: untouched
    expect(px(out, 100, 40)).toEqual(px(src, 100, 40)); // the glass
    const plain = await sharp({ create: { width: 50, height: 50, channels: 4, background: "#9a9488ff" } }).png().toBuffer();
    await expect(refinish(plain, "#2b2420")).rejects.toThrow("no warm metal");
  });

  it("keeps the frame whole where the brass reflects white and is as pale as the glass (CON-408)", async () => {
    // the same ring, with a 20 px stretch at the right that shows no warmth at all
    const svg = `<svg width="200" height="200" xmlns="http://www.w3.org/2000/svg">
      <circle cx="100" cy="100" r="90" fill="#c8a060"/><rect x="180" y="90" width="20" height="20" fill="#e2dcd6" clip-path="url(#c)"/>
      <clipPath id="c"><circle cx="100" cy="100" r="90"/></clipPath>
      <circle cx="100" cy="100" r="84" fill="#9a9488"/>
    </svg>`;
    const cut = await sharp(Buffer.from(svg)).ensureAlpha().png().toBuffer();
    const out = await sharp(await refinish(cut, "#2b2420")).raw().toBuffer();
    // all around, the middle of the frame (87 px from the centre) is dark: no hole
    for (let a = 0; a < 360; a += 3) {
      const x = Math.round(99.5 + 87 * Math.cos((a * Math.PI) / 180)), y = Math.round(99.5 + 87 * Math.sin((a * Math.PI) / 180));
      expect(out[(y * 200 + x) * 4], `at ${a} degrees`).toBeLessThan(80);
    }
    expect(out[(100 * 200 + 178) * 4]).toBeGreaterThan(140); // the glass beside the pale stretch
  });
});

describe("cut none: a photo that is already a cutout", () => {
  it("keeps it and says how much is product; refuses a photo without transparency", async () => {
    const half = await sharp({ create: { width: 10, height: 10, channels: 4, background: "#00000000" } })
      .composite([{ input: { create: { width: 5, height: 10, channels: 4, background: "#ff0000ff" } }, left: 0, top: 0 }]).png().toBuffer();
    const r = await alreadyCut({ bytes: new Uint8Array(half), mime: "image/png" });
    expect(r.coverage).toBeCloseTo(0.5);
    await expect(alreadyCut(await realPng())).rejects.toThrow("transparency");
  });
});

describe("deliver: batch files to catalogue items", () => {
  it("reads the shot, the look and the size from the folder and file names", () => {
    expect(describeFile("sable-walnut-45", "miroir-organique-laiton-60x90-studio-2.png")).toEqual({
      draft: false, product: "miroir-organique-laiton", size: "60x90", shot: "packshot", look: "walnut", version: 2, aspect: "4:5" });
    const room = describeFile("lune-neutral-169", "miroir-rond-led-100-room-100-1.png");
    expect(room).toMatchObject({ product: "miroir-rond-led", shot: "room", look: "neutral", aspect: "16:9" });
    expect(showsOf(room!)).toEqual({ size: "100", finish: "neutral" });
    // a packshot cannot tell sizes apart: it shows the look only
    expect(showsOf(describeFile("capsule-45", "miroir-capsule-led-50x90-studio-1.png")!)).toEqual({});
    expect(describeFile("galet-45", "draft-galet-90x59-angle-1.png")).toMatchObject({ draft: true, product: "galet", shot: "angle" });
    expect(describeFile("galet-45", "report.csv")).toBeNull();
  });
});
