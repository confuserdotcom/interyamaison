/**
 * Which backend makes the picture, and what happens when it cannot.
 *
 * `auto` tries the local GPU first (free, private, our tuned model) and moves on to Gemini
 * when the laptop is off, ComfyUI is not running, or the local job fails or takes too long.
 * A refusal (bad prompt, refused content) is not a reason to spend cloud credits on the same
 * request, so it stops the chain instead of falling through.
 *
 * Pure: backends are passed in, so the order and the fallback are unit-tested without a GPU
 * or a network (engine.test.ts).
 */

/** @typedef {{ bytes: Uint8Array, mime: string }} Picture */
/** @typedef {"1:1"|"4:5"|"3:4"|"2:3"|"16:9"|"9:16"} Aspect */
/** @typedef {{ prompt: string, refs: Picture[], aspect: Aspect, seed?: number }} Ask */
/**
 * @typedef {object} Backend
 * @property {"local"|"gemini"} id
 * @property {string} model
 * @property {() => Promise<{ ok: boolean, why?: string }>} ready  fast check, no generation
 * @property {(ask: Ask) => Promise<Picture>} edit
 */

export const ASPECTS = /** @type {const} */ (["1:1", "4:5", "3:4", "2:3", "16:9", "9:16"]);
/** the local graph takes three references (graphs.mjs); the same limit everywhere keeps a fallback from changing the result's inputs */
export const MAX_REFS = 3;
export const MAX_PROMPT = 4000;

/** an error that says whether another backend (or a later try) may succeed */
export class GenError extends Error {
  /** @param {string} backend @param {string} message @param {boolean} [retry] */
  constructor(backend, message, retry = false) {
    super(`${backend}: ${message}`);
    this.name = "GenError";
    this.backend = backend;
    this.retry = retry;
  }
}

/**
 * Checks an incoming request at the boundary. Throws a GenError (not retryable) on bad input.
 * @param {any} ask
 * @returns {Ask}
 */
export function checkAsk(ask) {
  const bad = (m) => { throw new GenError("request", m); };
  if (!ask || typeof ask !== "object") bad("expected an object");
  if (typeof ask.prompt !== "string" || !ask.prompt.trim()) bad("prompt is required");
  if (ask.prompt.length > MAX_PROMPT) bad(`prompt is longer than ${MAX_PROMPT} characters`);
  if (!Array.isArray(ask.refs) || ask.refs.length < 1) bad("at least one reference picture is required");
  if (ask.refs.length > MAX_REFS) bad(`at most ${MAX_REFS} reference pictures`);
  for (const r of ask.refs) {
    if (!(r?.bytes instanceof Uint8Array) || r.bytes.length === 0) bad("a reference picture is empty");
    if (!/^image\/(png|jpeg|webp)$/.test(r.mime)) bad(`unsupported picture type ${r.mime}`);
  }
  const aspect = ask.aspect ?? "4:5";
  if (!ASPECTS.includes(aspect)) bad(`aspect must be one of ${ASPECTS.join(", ")}`);
  const seed = ask.seed;
  if (seed !== undefined && !(Number.isInteger(seed) && seed >= 0 && seed <= 2 ** 32)) bad("seed must be a whole number");
  return { prompt: ask.prompt.trim(), refs: ask.refs, aspect, seed };
}

/**
 * The backends to try, in order, for a requested mode.
 * @param {"auto"|"local"|"gemini"} mode
 * @param {Backend[]} available  backends that are configured (gemini only with a key)
 */
export function plan(mode, available) {
  const by = (id) => available.filter((b) => b.id === id);
  if (mode === "local") return by("local");
  if (mode === "gemini") return by("gemini");
  return [...by("local"), ...by("gemini")];
}

/**
 * Makes one picture, falling back along the plan.
 * @param {Ask} ask
 * @param {Backend[]} backends  in order
 * @returns {Promise<{ picture: Picture, backend: string, model: string, ms: number, skipped: string[] }>}
 */
export async function generate(ask, backends) {
  if (!backends.length) throw new GenError("imagegen", "no backend configured (start ComfyUI, or set GEMINI_API_KEY)");
  /** reasons each earlier backend was passed over, returned so the caller can see a fallback happened */
  const skipped = [];
  for (const b of backends) {
    const last = b === backends[backends.length - 1];
    const r = await b.ready().catch((e) => ({ ok: false, why: String(e?.message ?? e) }));
    if (!r.ok) {
      skipped.push(`${b.id}: ${r.why ?? "not ready"}`);
      continue;
    }
    const t0 = Date.now();
    try {
      const picture = await b.edit(ask);
      return { picture, backend: b.id, model: b.model, ms: Date.now() - t0, skipped };
    } catch (e) {
      const err = e instanceof GenError ? e : new GenError(b.id, String(e?.message ?? e), true);
      // a refusal stays a refusal elsewhere: do not pay a second provider to hear it again
      if (!err.retry || last) throw withSkipped(err, skipped);
      skipped.push(`${b.id}: ${err.message}`);
    }
  }
  throw new GenError("imagegen", `no backend could answer (${skipped.join("; ")})`, true);
}

function withSkipped(err, skipped) {
  if (skipped.length) err.message += ` (before that: ${skipped.join("; ")})`;
  return err;
}

/** output size for the local model: about one megapixel, sides multiple of 16 */
export const SIZES = {
  "1:1": [1024, 1024],
  "4:5": [912, 1136],
  "3:4": [880, 1168],
  "2:3": [832, 1248],
  "16:9": [1360, 768],
  "9:16": [768, 1360],
};
