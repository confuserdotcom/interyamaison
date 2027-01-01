#!/usr/bin/env node
/**
 * The 3D view's effects (components/studio/effects.gen.js), cut down to the seven we draw.
 *
 * `postprocessing` is one file of some forty effects. Next's bundler keeps every one of them, because
 * it cannot tell that an unused class is safe to drop, so phones downloaded lens flares and film
 * grain nobody sees. esbuild can tell. This script writes what is left to a file of our own.
 *
 *   node scripts/effects.mjs          write it again (after updating one of the libraries)
 *   node scripts/effects.mjs --check  fail when it no longer matches the installed libraries
 */
import { readFileSync, writeFileSync } from "node:fs";

const OUT = "components/studio/effects.gen.js";
const LIBS = ["@react-three/postprocessing", "postprocessing", "n8ao", "maath"];
const from = LIBS.map((l) => `${l} ${JSON.parse(readFileSync(`node_modules/${l}/package.json`, "utf8")).version}`).join(", ");
const banner = `// Made by scripts/effects.mjs from ${from}. Do not edit by hand.`;

if (process.argv.includes("--check")) {
  if (readFileSync(OUT, "utf8").split("\n")[0] !== banner) {
    console.error(`${OUT} was made from other versions than those installed (${from}). Run: node scripts/effects.mjs`);
    process.exit(1);
  }
  console.log(`effects: ${OUT} matches the installed libraries`);
} else {
  const { build } = await import("esbuild");
  const r = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        export { Bloom, EffectComposer, LUT, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
        export { BloomEffect, EffectComposer as Composer, EffectPass, LUT3DEffect, LookupTexture, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
        export { N8AOPostPass } from "n8ao";`,
    },
    bundle: true, format: "esm", target: "es2022", legalComments: "inline", banner: { js: banner }, write: false,
    external: ["three", "react", "react/jsx-runtime", "@react-three/fiber"],
  });
  writeFileSync(OUT, r.outputFiles[0].text);
  console.log(`${OUT}: ${Math.round(r.outputFiles[0].text.length / 1024)} KB, from ${from}`);
}
