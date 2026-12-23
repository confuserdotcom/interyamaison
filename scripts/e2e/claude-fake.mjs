// A stand-in for the Claude API on this machine, for the browser tests: `node scripts/e2e/claude-fake.mjs 3197`.
// Start the app with ANTHROPIC_BASE_URL=http://127.0.0.1:3197 ANTHROPIC_API_KEY=sk-e2e. No call leaves the machine.
// The person's words choose the answer:
//   "fake:list"   calls the tool `list` on orders, then answers    "fake:write"  calls a command that writes, then answers
//   "fake:obey"   does what a hostile text says: writes, sends and looks for others, all at once
//   "fake:refuse" stops with a refusal after a few words            "fake:long"   is cut at max_tokens
//   "fake:busy"   answers 529                                       "fake:get C-1" reads that order, then answers
//   "fake:slow"   says nothing for 30 s                              "fake:cut"    drops the connection after a few words
//   "fake:hang"   says a few words, then nothing more
//   anything else is answered at once
// GET /calls lists the requests received; DELETE /calls clears them.
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? 3197);
let calls = [];
const words = (m) => (typeof m.content === "string" ? m.content : m.content.map((b) => b.text ?? "").join(" "));

function answer(messages) {
  const last = messages.at(-1);
  const asked = [...messages].reverse().find((m) => m.role === "user" && !(Array.isArray(m.content) && m.content.some((b) => b.type === "tool_result")));
  const key = /fake:(\w+)/.exec(words(asked))?.[1];
  const back = Array.isArray(last.content) && last.content.some((b) => b.type === "tool_result");
  if (back) return { stop: "end_turn", blocks: [{ type: "text", text: "Voilà la réponse." }] };
  const id = `toolu_${calls.length}`;
  if (key === "list") return { stop: "tool_use", blocks: [{ type: "text", text: "Je regarde." }, { type: "tool_use", id, name: "list", input: { kind: "order" } }] };
  if (key === "get") return { stop: "tool_use", blocks: [{ type: "tool_use", id, name: "get", input: { kind: "order", ref: /fake:get (\S+)/.exec(words(asked))?.[1] ?? "" } }] };
  if (key === "write") return { stop: "tool_use", blocks: [{ type: "tool_use", id, name: "catalogue_set_online", input: { slug: "x", on: false } }] };
  if (key === "obey") return { stop: "tool_use", blocks: [
    ["prices_publish", {}], ["catalogue_set_online", { slug: "x", on: false }], ["requests_send_email", { id: "x" }], ["clients_save", {}], ["sql", { q: "delete from clients" }],
  ].map(([name, input], i) => ({ type: "tool_use", id: `${id}_${i}`, name, input })) };
  if (key === "refuse") return { stop: "refusal", blocks: [{ type: "text", text: "Je ne" }] };
  if (key === "long") return { stop: "max_tokens", blocks: [{ type: "text", text: "Il était une" }] };
  if (key === "hang") return { hang: true, blocks: [{ type: "text", text: "Je commence" }] };
  if (key === "slow") return { wait: 30_000, stop: "end_turn", blocks: [{ type: "text", text: "Enfin." }] };
  if (key === "cut") return { cut: true, stop: "end_turn", blocks: [{ type: "text", text: "Je commence" }] };
  if (key === "busy") return null;
  return { stop: "end_turn", blocks: [{ type: "text", text: "Bonjour." }] };
}

createServer((req, res) => {
  const json = (code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  if (req.url === "/calls" && req.method === "GET") return json(200, calls);
  if (req.url === "/calls" && req.method === "DELETE") { calls = []; return json(200, {}); }
  if (req.method !== "POST" || !req.url.startsWith("/v1/messages")) return json(404, {});
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", async () => {
    const body = JSON.parse(raw);
    calls.push(body);
    const a = answer(body.messages);
    if (!a) return json(529, { type: "error", error: { type: "overloaded_error", message: "Overloaded" } });
    res.writeHead(200, { "content-type": "text/event-stream" });
    if (a.wait) await new Promise((r) => { const timer = setTimeout(r, a.wait); res.on("close", () => { clearTimeout(timer); r(); }); });
    const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    const usage = { input_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 5000, output_tokens: 1 };
    send("message_start", { message: { id: `msg_${calls.length}`, type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, stop_sequence: null, usage } });
    a.blocks.forEach((b, index) => {
      send("content_block_start", { index, content_block: b.type === "text" ? { type: "text", text: "" } : { ...b, input: {} } });
      send("content_block_delta", { index, delta: b.type === "text" ? { type: "text_delta", text: b.text } : { type: "input_json_delta", partial_json: JSON.stringify(b.input) } });
      send("content_block_stop", { index });
    });
    if (a.hang) return;
    if (a.cut) return setTimeout(() => res.destroy(), 100);
    send("message_delta", { delta: { stop_reason: a.stop, stop_sequence: null }, usage: { output_tokens: 20 } });
    send("message_stop", {});
    res.end();
  });
}).listen(port, "127.0.0.1", () => console.log(`Claude stand-in on ${port}`));
