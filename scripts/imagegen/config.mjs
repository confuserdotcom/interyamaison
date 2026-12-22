/**
 * Settings, from the environment only (npm scripts load .env.local when it exists):
 *
 *   COMFY_URL              local ComfyUI, default http://127.0.0.1:8188
 *   IMAGEGEN_LOCAL_MODEL   local graph, default flux3-klein; qwen-edit-2511 is the other (graphs.mjs, ADR 0034)
 *   IMAGEGEN_BACKEND       auto (local, then Gemini), local or gemini. Default auto
 *   IMAGEGEN_LOCAL_TIMEOUT_MS  give up on the local GPU after this, default 300000
 *   GEMINI_API_KEY         turns the cloud fallback on; GEMINI_IMAGE_MODEL picks its model
 *   IMAGEGEN_HOST / IMAGEGEN_PORT   where the service listens, default 127.0.0.1:8790
 *   IMAGEGEN_TOKEN         required when IMAGEGEN_HOST is not this computer
 */
import { comfyBackend } from "./comfy.mjs";
import { plan } from "./engine.mjs";
import { geminiBackend } from "./gemini.mjs";

export const MODES = ["auto", "local", "gemini"];

/** @param {Record<string, string | undefined>} [env] */
export function settings(env = process.env) {
  const mode = (env.IMAGEGEN_BACKEND || "auto").toLowerCase();
  if (!MODES.includes(mode)) throw new Error(`IMAGEGEN_BACKEND must be one of ${MODES.join(", ")}`);
  return {
    mode,
    comfyUrl: env.COMFY_URL || "http://127.0.0.1:8188",
    localModel: env.IMAGEGEN_LOCAL_MODEL || "flux3-klein",
    localTimeoutMs: Number(env.IMAGEGEN_LOCAL_TIMEOUT_MS) || 300_000,
    geminiKey: env.GEMINI_API_KEY?.trim() || "",
    geminiModel: env.GEMINI_IMAGE_MODEL?.trim() || "",
    host: env.IMAGEGEN_HOST || "127.0.0.1",
    port: Number(env.IMAGEGEN_PORT) || 8790,
    token: env.IMAGEGEN_TOKEN || "",
  };
}

/** every backend that is configured; the local GPU runs one picture at a time */
export function backends(s) {
  const local = serial(comfyBackend({ url: s.comfyUrl, model: s.localModel, timeoutMs: s.localTimeoutMs }));
  const list = [local];
  if (s.geminiKey) list.push(geminiBackend({ key: s.geminiKey, model: s.geminiModel }));
  return list;
}

/** the backends to try for one request: the request may narrow the configured mode, never widen it */
export function chain(s, all, asked) {
  const mode = asked && MODES.includes(asked) ? asked : s.mode;
  if (s.mode !== "auto" && mode !== s.mode) return plan(s.mode, all);
  return plan(mode, all);
}

/** a queue of one: two pictures at once would not fit in 12 GB, and ComfyUI would queue them anyway */
function serial(b) {
  let tail = Promise.resolve();
  return {
    ...b,
    edit(ask) {
      const run = tail.then(() => b.edit(ask));
      tail = run.catch(() => {});
      return run;
    },
  };
}
