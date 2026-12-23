/**
 * What a call to Claude costs: the one place that holds the prices (CON-333, ADR 0030).
 *
 * Prices are US dollars per million tokens, checked on 2026-12-22 at
 * https://platform.claude.com/docs/en/about-claude/pricing. Costs are whole millionths of a dollar
 * ("microusd"), always rounded up: a small call costs far less than a cent, and a cap must never
 * undercount.
 */
type Rates = { input: number; cacheRead: number; cacheWrite5m: number; cacheWrite1h: number; output: number };

const OPUS: Rates = { input: 4, cacheRead: 0.2, cacheWrite5m: 5, cacheWrite1h: 8, output: 20 };
const SONNET: Rates = { input: 2, cacheRead: 0.1, cacheWrite5m: 2.5, cacheWrite1h: 4, output: 10 };
const HAIKU: Rates = { input: 0.1, cacheRead: 0.01, cacheWrite5m: 0.125, cacheWrite1h: 0.2, output: 0.5 };
const HAIKU_LONG: Rates = { input: 0.5, cacheRead: 0.05, cacheWrite5m: 0.625, cacheWrite1h: 1, output: 2.5 };

/** `long` replaces every price of a call whose whole prompt, cached part included, is over `over` tokens */
const PRICES: Record<string, { rates: Rates; long?: { over: number; rates: Rates } }> = {
  "claude-opus-5-6": { rates: OPUS },
  "claude-opus-5-5": { rates: OPUS },
  "claude-sonnet-5-6": { rates: SONNET },
  "claude-sonnet-5-5": { rates: SONNET },
  "claude-haiku-5-5": { rates: HAIKU, long: { over: 100_000, rates: HAIKU_LONG } },
};

export const PRICED_MODELS = Object.keys(PRICES);

/** the part of the API's `usage` that is billed; a missing or null count is 0 */
export type Usage = {
  input_tokens: number | null;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  /** how the cache writes split by lifetime; without it they are all 5-minute ones, the default */
  cache_creation?: { ephemeral_5m_input_tokens: number; ephemeral_1h_input_tokens: number } | null;
};

/** what a finished call cost, in microusd; null for a model without a price, which must not be called */
export function callCost(model: string, u: Usage): number | null {
  if (!Object.hasOwn(PRICES, model)) return null;
  const { rates, long } = PRICES[model];
  const input = u.input_tokens ?? 0, read = u.cache_read_input_tokens ?? 0;
  const written = u.cache_creation_input_tokens ?? 0;
  const write1h = Math.min(u.cache_creation?.ephemeral_1h_input_tokens ?? 0, written);
  const r = long && input + read + written > long.over ? long.rates : rates;
  // thousandths of a dollar per million tokens are whole numbers, so nothing is lost to floating point
  const milli = (tokens: number, dollars: number) => tokens * Math.round(dollars * 1000);
  return Math.ceil((
    milli(input, r.input) + milli(read, r.cacheRead) + milli(written - write1h, r.cacheWrite5m)
    + milli(write1h, r.cacheWrite1h) + milli(u.output_tokens, r.output)
  ) / 1000);
}

/**
 * The most a call can cost, held against the day's caps before it is made: nothing read from the
 * cache, the whole prompt written to it (5 minutes), and the answer as long as `maxTokens` allows.
 */
export const maxCost = (model: string, promptTokens: number, maxTokens: number): number | null =>
  callCost(model, { input_tokens: 0, cache_creation_input_tokens: promptTokens, output_tokens: maxTokens });
