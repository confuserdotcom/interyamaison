/**
 * The local backend: ComfyUI running on this laptop's GPU (installed by install.mjs).
 *
 * ComfyUI is driven through its own HTTP API: upload the pictures, queue a graph, poll the
 * history until the result is saved, download it. The graphs are built here in code
 * (graphs.mjs), so a model change is one function and a review shows exactly what runs.
 */
import { createHash } from "node:crypto";
import sharp from "sharp";
import { GenError, SIZES } from "./engine.mjs";
import { GRAPHS } from "./graphs.mjs";

/**
 * The HTTP plumbing every local job shares (editing, cutting out).
 * @param {{ url?: string, timeoutMs?: number, fetchImpl?: typeof fetch }} [o]
 */
export function comfyClient(o = {}) {
  const url = (o.url ?? "http://127.0.0.1:8188").replace(/\/$/, "");
  const timeoutMs = o.timeoutMs ?? 300_000;
  const f = o.fetchImpl ?? fetch;

  const call = async (path, init = {}, ms = 30_000) => {
    let res;
    try {
      res = await f(`${url}${path}`, { ...init, signal: AbortSignal.timeout(ms) });
    } catch (e) {
      throw new GenError("local", e?.name === "TimeoutError" ? `no answer from ComfyUI in ${ms / 1000} s` : `ComfyUI not reachable at ${url}`, true);
    }
    if (!res.ok) {
      const body = (await res.text().catch(() => "")).slice(0, 300);
      // 400 from /prompt means the graph or a model file is wrong: retrying will not fix it,
      // but Gemini can still make the picture, so the engine is told it may move on
      throw new GenError("local", `ComfyUI ${res.status} on ${path}: ${body}`, true);
    }
    return res;
  };

  return {
    url,
    call,
    json: async (path) => (await call(path)).json(),

    async ready() {
      try {
        const s = await (await call("/system_stats", {}, 2_500)).json();
        if (!s?.devices?.[0]) return { ok: false, why: "ComfyUI sees no GPU" };
        return { ok: true };
      } catch (e) {
        return { ok: false, why: e.message.replace(/^local: /, "") };
      }
    },

    /**
     * Uploads a picture under a name made from its content, so the same picture sent twice
     * is stored once and ComfyUI's input folder does not grow with every request.
     * @param {import("./engine.mjs").Picture} pic
     */
    async upload(pic) {
      const ext = pic.mime === "image/png" ? "png" : pic.mime === "image/webp" ? "webp" : "jpg";
      const name = `imagegen-${createHash("sha256").update(pic.bytes).digest("hex").slice(0, 24)}.${ext}`;
      const form = new FormData();
      form.append("image", new Blob([pic.bytes], { type: pic.mime }), name);
      form.append("overwrite", "true");
      const up = await (await call("/upload/image", { method: "POST", body: form })).json();
      return up.subfolder ? `${up.subfolder}/${up.name}` : up.name;
    },

    /** queues a graph, waits for its first saved picture, and downloads it */
    async run(graph) {
      const q = await (await call("/prompt", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: graph }) })).json();
      if (!q.prompt_id) throw new GenError("local", `ComfyUI refused the graph: ${JSON.stringify(q.node_errors ?? q).slice(0, 300)}`, true);
      const out = await waitFor(q.prompt_id);
      const img = await call(`/view?${new URLSearchParams({ filename: out.filename, subfolder: out.subfolder ?? "", type: out.type ?? "output" })}`);
      return { bytes: new Uint8Array(await img.arrayBuffer()), mime: img.headers.get("content-type")?.split(";")[0] || "image/png" };
    },
  };

  async function waitFor(id) {
    const end = Date.now() + timeoutMs;
    // ComfyUI is on this computer: asking every 250 ms costs nothing, and a longer, growing
    // wait added up to 2 s to every picture (and made bench timings round to the same value)
    while (Date.now() < end) {
      await new Promise((r) => setTimeout(r, 250));
      const h = (await (await call(`/history/${id}`)).json())[id];
      if (!h) continue;
      if (h.status?.status_str === "error") {
        const msg = h.status.messages?.find((m) => m[0] === "execution_error")?.[1];
        const text = msg ? `${msg.node_type}: ${msg.exception_message}`.trim() : "the graph failed";
        // out of GPU memory is the usual cause: another program holds VRAM
        throw new GenError("local", text.slice(0, 300), true);
      }
      const pic = Object.values(h.outputs ?? {}).flatMap((o) => o.images ?? [])[0];
      if (pic) return pic;
      if (h.status?.completed) throw new GenError("local", "the graph finished without a picture", true);
    }
    // stop the job so the GPU is free for the next one
    await call("/interrupt", { method: "POST" }).catch(() => {});
    throw new GenError("local", `no picture after ${timeoutMs / 1000} s`, true);
  }
}

/**
 * @param {{ url?: string, model?: string, timeoutMs?: number, fetchImpl?: typeof fetch }} [o]
 * @returns {import("./engine.mjs").Backend}
 */
export function comfyBackend(o = {}) {
  const modelId = o.model ?? "qwen-edit-2511";
  const graph = GRAPHS[modelId];
  if (!graph) throw new GenError("local", `unknown local model "${modelId}" (known: ${Object.keys(GRAPHS).join(", ")})`);
  const c = comfyClient(o);
  /** @type {any} */
  let ctx;

  return {
    id: "local",
    model: graph.label,
    ready: c.ready,
    async edit(ask) {
      const [width, height] = SIZES[ask.aspect];
      const names = [];
      for (const [i, ref] of ask.refs.entries()) names.push(await c.upload(await fitRef(ref, i === 0 ? [width, height] : null)));
      const seed = ask.seed ?? Math.floor(Math.random() * 2 ** 32);
      // per-model setup read once from ComfyUI (FLUX: the upsampler's instructions)
      ctx ??= graph.prepare ? await graph.prepare(c.json).catch((e) => {
        throw new GenError("local", String(e.message ?? e).replace(/^local: /, ""), true);
      }) : {};
      return c.run(graph.build({ prompt: ask.prompt, images: names, width, height, seed, ctx }));
    },
  };
}

/**
 * Sizes a reference before upload. The first one is the frame of the answer: it is cropped to
 * the output's exact size, so the model's canvas and ours are the same. The others are only
 * capped at about one megapixel (sides multiple of 16), so a 4000 px phone photo costs no
 * extra time or memory.
 * @param {import("./engine.mjs").Picture} ref @param {[number, number] | null} frame
 */
export async function fitRef(ref, frame) {
  const img = sharp(ref.bytes).rotate();
  if (frame) return { bytes: new Uint8Array(await img.resize(frame[0], frame[1], { fit: "cover" }).png().toBuffer()), mime: "image/png" };
  const { width = 0, height = 0 } = await sharp(ref.bytes).rotate().metadata();
  const s = Math.min(1, Math.sqrt((1024 * 1024) / (width * height)));
  const w = Math.max(16, Math.floor((width * s) / 16) * 16);
  const h = Math.max(16, Math.floor((height * s) / 16) * 16);
  return { bytes: new Uint8Array(await img.resize(w, h, { fit: "cover" }).png().toBuffer()), mime: "image/png" };
}
