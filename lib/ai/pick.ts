import type { ImageProviderId, TextProviderId } from "./types";

/**
 * Which company answers, decided only from the environment, so switching provider is a
 * matter of keys and never of code:
 *
 * 1. AI_TEXT_PROVIDER / AI_IMAGE_PROVIDER name one explicitly (when its key is there);
 * 2. otherwise the first provider in the order below whose key is set;
 * 3. otherwise none: every feature falls back to its manual path.
 */
type Env = Record<string, string | undefined>;

const has = (env: Env, ...names: string[]) => names.every((n) => !!env[n]?.trim());

export const TEXT_KEYS: Record<TextProviderId, string[]> = {
  anthropic: ["ANTHROPIC_API_KEY"],
  openai: ["OPENAI_API_KEY"],
  gemini: ["GEMINI_API_KEY"],
};

export const IMAGE_KEYS: Record<ImageProviderId, string[]> = {
  gemini: ["GEMINI_API_KEY"],
  higgsfield: ["HIGGSFIELD_API_KEY_ID", "HIGGSFIELD_API_KEY_SECRET"],
  openai: ["OPENAI_API_KEY"],
};

/** order used when nothing is named: the best fit for the job first */
const TEXT_ORDER: TextProviderId[] = ["anthropic", "openai", "gemini"];
const IMAGE_ORDER: ImageProviderId[] = ["gemini", "higgsfield", "openai"];

function pick<T extends string>(keys: Record<T, string[]>, order: T[], named: string | undefined, env: Env): T | null {
  const want = named?.trim().toLowerCase() as T | undefined;
  if (want && Object.hasOwn(keys, want) && has(env, ...keys[want])) return want;
  return order.find((id) => has(env, ...keys[id])) ?? null;
}

export const pickText = (env: Env = process.env) => pick(TEXT_KEYS, TEXT_ORDER, env.AI_TEXT_PROVIDER, env);
export const pickImage = (env: Env = process.env) => pick(IMAGE_KEYS, IMAGE_ORDER, env.AI_IMAGE_PROVIDER, env);

/** a named provider whose key is missing: shown on the settings page so the mistake is visible */
export function misnamed(env: Env = process.env): string[] {
  const out: string[] = [];
  const t = env.AI_TEXT_PROVIDER?.trim().toLowerCase();
  if (t && (!Object.hasOwn(TEXT_KEYS, t) || !has(env, ...TEXT_KEYS[t as TextProviderId]))) out.push(`AI_TEXT_PROVIDER=${t}`);
  const i = env.AI_IMAGE_PROVIDER?.trim().toLowerCase();
  if (i && (!Object.hasOwn(IMAGE_KEYS, i) || !has(env, ...IMAGE_KEYS[i as ImageProviderId]))) out.push(`AI_IMAGE_PROVIDER=${i}`);
  return out;
}
