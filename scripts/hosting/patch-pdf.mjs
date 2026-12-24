// pdfkit loads its built-in fonts with createRequire("#standard-fonts/…"), which a Worker cannot follow.
// Two copies are installed (ours and the one @react-pdf/font brings), each with its own spelling.
// After the OpenNext build, point those calls at the files themselves, so wrangler bundles them.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const file = ".open-next/server-functions/default/handler.mjs";
let n = 0;
const out = readFileSync(file, "utf8").replace(/[\w$]+\((["'`])(#|\.\/)standard-fonts\/(\w+)(?:\.cjs)?\1\)/g, (all, _q, _from, name) => {
  const font = resolve("node_modules/pdfkit/js/standard-fonts", `${name}.cjs`);
  if (!existsSync(font)) return all;
  n++;
  return `require(${JSON.stringify(font)})`;
});
if (!n && !out.includes("js/standard-fonts/Helvetica.cjs")) throw new Error("no built-in font call found: pdfkit changed, look again");
writeFileSync(file, out);
console.log(`patched ${n} built-in font calls`);

// The PDF layout engine (yoga) carries its WebAssembly as text and compiles it at run time, which
// Workers forbid. Ship the binary as a file of the Worker (wrangler compiles it at upload) and use that.
const src = readFileSync(file, "utf8");
const b64 = src.match(/data:application\/octet-stream;base64,(AGFzb[A-Za-z0-9+/=]+)/);
if (b64) {
  // once next to the code that imports it, once at the root, where the Worker looks for it
  for (const to of [".open-next/server-functions/default/yoga.wasm", ".open-next/yoga.wasm"]) writeFileSync(to, Buffer.from(b64[1], "base64"));
  let calls = 0;
  const from = b64.index, tail = src.slice(from + b64[0].length).replace(/WebAssembly\.instantiate\(([\w$]+),\s*([\w$]+)\)/, (_all, _bytes, imports) => {
    calls++;
    return `WebAssembly.instantiate(__yoga,${imports}).then((instance)=>({instance}))`;
  });
  if (!calls) throw new Error("yoga changed, look again");
  writeFileSync(file, `import __yoga from "./yoga.wasm";\n${src.slice(0, from)}data:application/octet-stream;base64,${tail}`);
  console.log("patched the layout engine");
}
