import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { checkAsk, generate, GenError, plan, type Backend } from "./engine.mjs";
import { chain, settings } from "./config.mjs";
import { comfyBackend } from "./comfy.mjs";
import { GRAPHS } from "./graphs.mjs";
import { driftOf, place } from "./place.mjs";
import { makeServer } from "./server.mjs";

const png = { bytes: new Uint8Array([1, 2, 3]), mime: "image/png" };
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
    const b = comfyBackend({ fetchImpl: f });
    expect(await b.ready()).toEqual({ ok: true });
    const pic = await b.edit({ ...ask, seed: 42 });
    expect(Array.from(pic.bytes)).toEqual([7, 7]);
    const graph = (seen.find((s) => s.path === "/prompt")!.body as { prompt: Record<string, { class_type: string; inputs: Record<string, unknown> }> }).prompt;
    expect(graph.latent.inputs).toMatchObject({ width: 912, height: 1136 });
    expect(graph.sample.inputs).toMatchObject({ seed: 42, steps: 4, cfg: 1 });
    expect(graph.pos.inputs.image1).toEqual(["img1", 0]);
    expect(graph.img1.inputs.image).toBe("ref.png");
  });

  it("turns a failed graph into a retryable error with ComfyUI's reason", async () => {
    const { f } = fakeComfy(() => ({ status: { status_str: "error", messages: [["execution_error", { node_type: "KSampler", exception_message: "CUDA out of memory" }]] } }));
    await expect(comfyBackend({ fetchImpl: f }).edit(ask)).rejects.toMatchObject({ retry: true, message: expect.stringContaining("CUDA out of memory") });
  });

  it("is not ready when ComfyUI does not answer", async () => {
    const f = (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
    expect(await comfyBackend({ fetchImpl: f }).ready()).toMatchObject({ ok: false, why: expect.stringContaining("not reachable") });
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
