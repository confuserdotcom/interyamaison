// Proves with the real API that the assistant's prompt is cached (CON-334): two identical requests, and
// the second must read from the cache. First it counts, for free, the tokens of the heaviest kind of
// tool result against the 1,500 budget.
//
// The two requests are PAID, a few cents. Ask the owner first, then:
//   ANTHROPIC_API_KEY=… node scripts/assistant/cache-probe.mjs --pay
// Without --pay only the free count runs.
import { readFileSync, readdirSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";

const dir = new URL("../../lib/admin/assistant/__prefix__/", import.meta.url);
const files = readdirSync(dir);
if (files.length !== 1) throw new Error(`one prefix file expected, found ${files.join(", ")}`);
const { tools, system } = JSON.parse(readFileSync(new URL(files[0], dir), "utf8"));
const model = process.env.ANTHROPIC_MODEL || "claude-opus-5-6";
const ai = new Anthropic();

// rows led by an id weigh the most per character; cut at MAX_CHARS (lib/admin/assistant/text.ts)
const rows = Array.from({ length: 60 }, (_, i) => `${crypto.randomUUID()} | C-2026-${1000 + i} | Zoulikha Benaïssa | Prévue | Notre camionnette | 2026-12-${10 + (i % 20)} | Matin | Oujda | no`);
const { input_tokens } = await ai.messages.countTokens({ model, messages: [{ role: "user", content: rows.join("\n").slice(0, 3000) }] });
console.log(`a full tool result: ${input_tokens} tokens (budget 1500)`);
if (input_tokens > 1500) process.exitCode = 1;

if (!process.argv.includes("--pay")) {
  console.log("cache not tried: add --pay, with the owner's yes");
} else {
  // the same fields as requestFor() in lib/admin/assistant/request.ts, with a short answer
  const body = { model, max_tokens: 1000, thinking: { type: "adaptive" }, output_config: { effort: "low" }, cache_control: { type: "ephemeral" }, tools, system, messages: [{ role: "user", content: "Réponds seulement : prêt." }] };
  for (const n of [1, 2]) {
    const { usage, stop_reason } = await ai.messages.stream(body).finalMessage();
    console.log(`request ${n}: ${stop_reason}, input ${usage.input_tokens}, written ${usage.cache_creation_input_tokens}, read ${usage.cache_read_input_tokens}, output ${usage.output_tokens}`);
    if (n === 2 && !usage.cache_read_input_tokens) { console.error("NOT CACHED: something in the beginning of the prompt changes between calls"); process.exitCode = 1; }
  }
}
